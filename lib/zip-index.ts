import "server-only";
import { inflateRawSync } from "node:zlib";

// Reads a zip file a piece at a time: first the index at the end of the file,
// then each file's bytes. A 5 GB zip never has to fit in memory, and each file
// is read with a size cap so a "zip bomb" cannot fill the server.
// Handles ZIP64 (zips over 4 GB or with over 65,535 files).

export type ReadAt = (start: number, length: number) => Promise<Buffer>;

export type ZipEntry = {
  name: string;
  method: number;
  encrypted: boolean;
  compressedSize: number;
  size: number;
  localOffset: number;
};

const EOCD_SIG = 0x06054b50;
const EOCD_MIN = 22;
const MAX_COMMENT = 0xffff;
const ZIP64_LOCATOR_SIG = 0x07064b50;
const ZIP64_LOCATOR_SIZE = 20;
const ZIP64_EOCD_SIG = 0x06064b50;
const ZIP64_EOCD_SIZE = 56;
const CENTRAL_SIG = 0x02014b50;
const CENTRAL_FIXED = 46;
const LOCAL_SIG = 0x04034b50;
const LOCAL_FIXED = 30;
const ZIP64_EXTRA = 0x0001;
const U16_MAX = 0xffff;
const U32_MAX = 0xffffffff;
const FLAG_ENCRYPTED = 1;
const FLAG_UTF8 = 0x800;
const STORED = 0;
const DEFLATE = 8;
const BYTE = 8;

// Offsets inside the records, from the zip format notes (APPNOTE.TXT).
const EOCD_ENTRIES = 10;
const EOCD_CD_SIZE = 12;
const EOCD_CD_OFFSET = 16;
const LOC64_EOCD_OFFSET = 8;
const EOCD64_ENTRIES = 32;
const EOCD64_CD_SIZE = 40;
const EOCD64_CD_OFFSET = 48;
const CEN_FLAGS = 8;
const CEN_METHOD = 10;
const CEN_COMPRESSED = 20;
const CEN_SIZE = 24;
const CEN_NAME_LEN = 28;
const CEN_EXTRA_LEN = 30;
const CEN_COMMENT_LEN = 32;
const CEN_LOCAL_OFFSET = 42;
const LOC_NAME_LEN = 26;
const LOC_EXTRA_LEN = 28;
const SIG_BYTES = 4;
const EXTRA_HEAD = 4;
const EXTRA_LEN_AT = 2;

export class ZipError extends Error {}

const u64 = (b: Buffer, at: number) => Number(b.readBigUInt64LE(at));

/** Where the index starts, how long it is and how many files it lists. */
async function findIndex(read: ReadAt, size: number): Promise<{ offset: number; length: number; entries: number }> {
  const tailLen = Math.min(size, EOCD_MIN + MAX_COMMENT);
  const tailStart = size - tailLen;
  const tail = await read(tailStart, tailLen);
  const sig = Buffer.alloc(SIG_BYTES);
  sig.writeUInt32LE(EOCD_SIG);
  const at = tail.lastIndexOf(sig);
  if (at < 0) throw new ZipError("This is not a zip file, or it is damaged.");
  const entries = tail.readUInt16LE(at + EOCD_ENTRIES);
  const length = tail.readUInt32LE(at + EOCD_CD_SIZE);
  const offset = tail.readUInt32LE(at + EOCD_CD_OFFSET);
  const zip64 = entries === U16_MAX || length === U32_MAX || offset === U32_MAX;
  if (!zip64) return { offset, length, entries };
  const locAt = at - ZIP64_LOCATOR_SIZE;
  if (locAt < 0 || tail.readUInt32LE(locAt) !== ZIP64_LOCATOR_SIG) throw new ZipError("This zip file is damaged.");
  const eocd64At = u64(tail, locAt + LOC64_EOCD_OFFSET);
  const rec = await read(eocd64At, ZIP64_EOCD_SIZE);
  if (rec.readUInt32LE(0) !== ZIP64_EOCD_SIG) throw new ZipError("This zip file is damaged.");
  return { offset: u64(rec, EOCD64_CD_OFFSET), length: u64(rec, EOCD64_CD_SIZE), entries: u64(rec, EOCD64_ENTRIES) };
}

/** Big sizes and offsets live in the ZIP64 extra field, in this order, only when the 32-bit field is full. */
function zip64Values(extra: Buffer, want: { size: boolean; compressed: boolean; offset: boolean }) {
  const blocks = (at: number): Buffer | null => {
    if (at + EXTRA_HEAD > extra.length) return null;
    const id = extra.readUInt16LE(at);
    const len = extra.readUInt16LE(at + EXTRA_LEN_AT);
    return id === ZIP64_EXTRA ? extra.subarray(at + EXTRA_HEAD, at + EXTRA_HEAD + len) : blocks(at + EXTRA_HEAD + len);
  };
  const data = blocks(0);
  if (!data) return {};
  const order = (["size", "compressed", "offset"] as const).filter((k) => want[k]);
  return Object.fromEntries(order.map((k, i) => [k, u64(data, i * BYTE)])) as Partial<Record<"size" | "compressed" | "offset", number>>;
}

/** Every file listed in the zip, folders left out. */
export async function readZipIndex(read: ReadAt, size: number): Promise<ZipEntry[]> {
  const idx = await findIndex(read, size);
  if (idx.offset + idx.length > size) throw new ZipError("This zip file is damaged.");
  const cd = await read(idx.offset, idx.length);
  const out = Array.from({ length: idx.entries }).reduce<{ at: number; list: ZipEntry[] }>(
    (acc) => {
      const { at } = acc;
      if (at + CENTRAL_FIXED > cd.length || cd.readUInt32LE(at) !== CENTRAL_SIG) throw new ZipError("This zip file is damaged.");
      const flags = cd.readUInt16LE(at + CEN_FLAGS);
      const nameLen = cd.readUInt16LE(at + CEN_NAME_LEN);
      const extraLen = cd.readUInt16LE(at + CEN_EXTRA_LEN);
      const commentLen = cd.readUInt16LE(at + CEN_COMMENT_LEN);
      const nameBuf = cd.subarray(at + CENTRAL_FIXED, at + CENTRAL_FIXED + nameLen);
      const extra = cd.subarray(at + CENTRAL_FIXED + nameLen, at + CENTRAL_FIXED + nameLen + extraLen);
      const size32 = cd.readUInt32LE(at + CEN_SIZE);
      const comp32 = cd.readUInt32LE(at + CEN_COMPRESSED);
      const off32 = cd.readUInt32LE(at + CEN_LOCAL_OFFSET);
      const big = zip64Values(extra, { size: size32 === U32_MAX, compressed: comp32 === U32_MAX, offset: off32 === U32_MAX });
      const entry: ZipEntry = {
        name: nameBuf.toString(flags & FLAG_UTF8 ? "utf8" : "latin1"),
        method: cd.readUInt16LE(at + CEN_METHOD),
        encrypted: (flags & FLAG_ENCRYPTED) !== 0,
        compressedSize: big.compressed ?? comp32,
        size: big.size ?? size32,
        localOffset: big.offset ?? off32,
      };
      const next = at + CENTRAL_FIXED + nameLen + extraLen + commentLen;
      return { at: next, list: entry.name.endsWith("/") ? acc.list : [...acc.list, entry] };
    },
    { at: 0, list: [] },
  );
  return out.list;
}

/** One file's bytes. Refuses files bigger than maxBytes once unpacked. */
export async function readZipEntry(read: ReadAt, entry: ZipEntry, maxBytes: number): Promise<Buffer> {
  if (entry.encrypted) throw new ZipError("This file is password-protected.");
  if (entry.size > maxBytes) throw new ZipError("This file is larger than the limit.");
  if (entry.method !== STORED && entry.method !== DEFLATE) throw new ZipError("This file uses a zip format Whitlock cannot read.");
  const head = await read(entry.localOffset, LOCAL_FIXED);
  if (head.length < LOCAL_FIXED || head.readUInt32LE(0) !== LOCAL_SIG) throw new ZipError("This zip file is damaged.");
  const start = entry.localOffset + LOCAL_FIXED + head.readUInt16LE(LOC_NAME_LEN) + head.readUInt16LE(LOC_EXTRA_LEN);
  const data = await read(start, entry.compressedSize);
  if (entry.method === STORED) return data;
  try {
    return inflateRawSync(data, { maxOutputLength: maxBytes });
  } catch {
    throw new ZipError("This file could not be unpacked. It may be damaged or larger than the limit.");
  }
}
