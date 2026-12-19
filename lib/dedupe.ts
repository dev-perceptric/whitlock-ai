import "server-only";
import { createHash } from "node:crypto";

// Duplicate checks for uploads.
// Exact: the same bytes (SHA-256). Near: the same text with small changes, such as
// a re-saved copy or one fixed typo. A 64-bit SimHash of three-word groups finds likely
// matches fast; each one is then checked by how many three-word groups the two texts share.

const BITS = 64;
const SHINGLE = 3;
const MAX_SHINGLES = 20_000;
const BINARY = 2;
/** Fewer words than this and the text is too short to call a near duplicate. */
export const MIN_WORDS = 50;
/** Two SimHashes this many bits apart or closer are worth checking word by word. */
export const NEAR_BITS = 12;
/** Share of three-word groups two texts must have in common to count as near duplicates. */
export const NEAR_SHARE = 0.9;

export const contentHash = (data: Buffer) => createHash("sha256").update(data).digest("hex");

const word64 = (s: string) => createHash("md5").update(s).digest().readBigUInt64BE(0);

const wordsOf = (text: string) => text.toLowerCase().split(" ").join("\n").split("\n").map((w) => w.trim()).filter(Boolean);

/** The text's three-word groups, up to a limit. */
function shingles(words: string[]): string[] {
  const count = Math.min(words.length - SHINGLE + 1, MAX_SHINGLES);
  return Array.from({ length: Math.max(count, 0) }, (_, i) => words.slice(i, i + SHINGLE).join(" "));
}

/** A 64-bit fingerprint of the text, as a signed value for a Postgres bigint. Null for short texts. */
export function simhash(text: string): bigint | null {
  const words = wordsOf(text);
  if (words.length < MIN_WORDS) return null;
  const weights = shingles(words).reduce<number[]>((acc, group) => {
    const h = word64(group);
    return acc.map((w, bit) => w + ((h >> BigInt(bit)) & BigInt(1) ? 1 : -1));
  }, new Array<number>(BITS).fill(0));
  const value = weights.reduce((v, w, bit) => (w > 0 ? v | (BigInt(1) << BigInt(bit)) : v), BigInt(0));
  return BigInt.asIntN(BITS, value);
}

/** How many bits differ between two fingerprints. */
export function bitsApart(a: bigint, b: bigint): number {
  const x = BigInt.asUintN(BITS, a ^ b);
  return x.toString(BINARY).split("").filter((c) => c === "1").length;
}

/** True when two texts share most of their three-word groups. */
export function nearlySame(a: string, b: string): boolean {
  const left = new Set(shingles(wordsOf(a)));
  const right = new Set(shingles(wordsOf(b)));
  if (!left.size || !right.size) return false;
  const shared = [...left].filter((g) => right.has(g)).length;
  return shared / (left.size + right.size - shared) >= NEAR_SHARE;
}
