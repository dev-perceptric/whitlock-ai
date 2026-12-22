import "server-only";
import { FILE_MS, outbound } from "./outbound";
import fs from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import path from "node:path";
import { AwsClient } from "aws4fetch";
import { isUuid } from "./db";

// Files are kept under one key per file, one folder per firm:
//   org/{org_id}/{document_id}
// Two places can hold them:
// - Cloud storage (S3, Cloudflare R2, OVH Object Storage) when S3_BUCKET is set.
// - Local disk under STORAGE_DIR otherwise (development and small installs).

const HTTP_NOT_FOUND = 404;
const ERROR_TEXT_MAX = 200;

export function storageKey(orgId: string, documentId: string): string {
  if (!isUuid(orgId) || !isUuid(documentId)) throw new Error("storageKey: invalid id");
  return `org/${orgId}/${documentId}`;
}

type Driver = {
  name: "s3" | "disk";
  put: (key: string, data: Buffer) => Promise<void>;
  get: (key: string) => Promise<Buffer>;
  remove: (key: string) => Promise<void>;
  list: (prefix: string) => Promise<string[]>;
  /** length bytes starting at start. */
  range: (key: string, start: number, length: number) => Promise<Buffer>;
  /** Size in bytes, or null if there is no such file. */
  size: (key: string) => Promise<number | null>;
};

// ---------------------------------------------------------------------------
// Local disk
// ---------------------------------------------------------------------------

function root(): string {
  return path.resolve(/*turbopackIgnore: true*/ process.env.STORAGE_DIR ?? "./storage");
}

function fullPath(key: string): string {
  const p = path.resolve(/*turbopackIgnore: true*/ root(), key);
  if (!p.startsWith(root() + path.sep)) throw new Error("storage: path escapes storage root");
  return p;
}

async function walk(dir: string): Promise<string[]> {
  const entries = await fs.readdir(/*turbopackIgnore: true*/ dir, { withFileTypes: true }).catch(() => []);
  const nested = await Promise.all(
    entries.map((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : Promise.resolve([path.join(dir, e.name)]))),
  );
  return nested.flat();
}

const disk: Driver = {
  name: "disk",
  put: async (key, data) => {
    const p = fullPath(key);
    await fs.mkdir(/*turbopackIgnore: true*/ path.dirname(p), { recursive: true });
    await fs.writeFile(/*turbopackIgnore: true*/ p, data);
  },
  get: async (key) => fs.readFile(/*turbopackIgnore: true*/ fullPath(key)),
  remove: async (key) => {
    await fs.rm(/*turbopackIgnore: true*/ fullPath(key), { force: true });
  },
  list: async (prefix) => {
    const files = await walk(root());
    return files.map((f) => path.relative(root(), f).split(path.sep).join("/")).filter((k) => k.startsWith(prefix));
  },
  size: async (key) => {
    const st = await fs.stat(/*turbopackIgnore: true*/ fullPath(key)).catch(() => null);
    return st ? st.size : null;
  },
  range: async (key, start, length) => {
    const fh = await fs.open(/*turbopackIgnore: true*/ fullPath(key), "r");
    try {
      const buf = Buffer.alloc(length);
      const { bytesRead } = await fh.read(buf, 0, length, start);
      return buf.subarray(0, bytesRead);
    } finally {
      await fh.close();
    }
  },
};

// ---------------------------------------------------------------------------
// S3-style cloud storage (signed with AWS Signature Version 4)
// ---------------------------------------------------------------------------

type S3Config = { bucket: string; endpoint: string; region: string; accessKeyId: string; secretAccessKey: string };

export function s3Config(): S3Config | null {
  const bucket = process.env.S3_BUCKET;
  if (!bucket) return null;
  const accessKeyId = process.env.S3_ACCESS_KEY_ID ?? "";
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY ?? "";
  if (!accessKeyId || !secretAccessKey) throw new Error("S3_BUCKET is set, but S3_ACCESS_KEY_ID or S3_SECRET_ACCESS_KEY is missing.");
  const region = process.env.S3_REGION || "auto";
  // Accepts: slashes at the end, as in "https://x.com//". Rejects: a URL with none, as in "https://x.com".
  // https://regex101.com/?regex=%5C%2F%2B%24&testString=https%3A%2F%2Fx.com%2F%2F
  const endpoint = (process.env.S3_ENDPOINT || `https://s3.${region}.amazonaws.com`).replace(/\/+$/, "");
  return { bucket, endpoint, region, accessKeyId, secretAccessKey };
}

function s3Driver(cfg: S3Config): Driver {
  const aws = new AwsClient({ accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey, region: cfg.region, service: "s3" });
  // Path-style URLs (endpoint/bucket/key) work on S3, R2, OVH and MinIO alike.
  const url = (key: string) => `${cfg.endpoint}/${cfg.bucket}/${key.split("/").map(encodeURIComponent).join("/")}`;
  /** Files can be large, so storage gets longer than other services. */
  const send = (to: string, init: RequestInit = {}) => aws.fetch(to, { ...init, signal: AbortSignal.timeout(FILE_MS) });
  const fail = async (what: string, res: Response): Promise<never> => {
    throw new Error(`Storage ${what} failed (${res.status}): ${(await res.text()).slice(0, ERROR_TEXT_MAX)}`);
  };
  const listPage = async (prefix: string, token: string): Promise<string[]> => {
    const q = new URLSearchParams({ "list-type": "2", prefix });
    if (token) q.set("continuation-token", token);
    const res = await send(`${cfg.endpoint}/${cfg.bucket}?${q}`);
    if (!res.ok) await fail("list", res);
    const xml = await res.text();
    // Accepts: one key in a list result, as in "<Key>org/a/b</Key>". Rejects: other tags, as in "<Size>3</Size>".
    // https://regex101.com/?regex=%3CKey%3E(%5B%5E%3C%5D*)%3C%2FKey%3E&flags=g&testString=%3CKey%3Eorg%2Fa%2Fb%3C%2FKey%3E
    const keys = Array.from(xml.matchAll(/<Key>([^<]*)<\/Key>/g), (m) => decodeXml(m[1]));
    // Accepts: the next page marker, as in "<NextContinuationToken>abc</NextContinuationToken>". Rejects: a list with no marker.
    // https://regex101.com/?regex=%3CNextContinuationToken%3E(%5B%5E%3C%5D*)%3C&testString=%3CNextContinuationToken%3Eabc%3C%2FNextContinuationToken%3E
    const next = xml.match(/<NextContinuationToken>([^<]*)</)?.[1];
    return next ? [...keys, ...(await listPage(prefix, decodeXml(next)))] : keys;
  };
  return {
    name: "s3",
    put: async (key, data) => {
      const res = await send(url(key), { method: "PUT", body: new Uint8Array(data) });
      if (!res.ok) await fail("upload", res);
    },
    get: async (key) => {
      const res = await send(url(key));
      if (!res.ok) await fail("download", res);
      return Buffer.from(await res.arrayBuffer());
    },
    remove: async (key) => {
      const res = await send(url(key), { method: "DELETE" });
      if (!res.ok && res.status !== HTTP_NOT_FOUND) await fail("delete", res);
    },
    list: (prefix) => listPage(prefix, ""),
    size: async (key) => {
      const res = await send(url(key), { method: "HEAD" });
      if (res.status === HTTP_NOT_FOUND) return null;
      if (!res.ok) await fail("check", res);
      return Number(res.headers.get("content-length") ?? 0);
    },
    range: async (key, start, length) => {
      const res = await send(url(key), { headers: { range: `bytes=${start}-${start + length - 1}` } });
      if (!res.ok) await fail("download", res);
      return Buffer.from(await res.arrayBuffer());
    },
  };
}

/** A link the browser can PUT one file to, straight into the bucket, for expiresSec seconds. */
async function presignS3(cfg: S3Config, key: string, expiresSec: number): Promise<string> {
  const aws = new AwsClient({ accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey, region: cfg.region, service: "s3" });
  const target = `${cfg.endpoint}/${cfg.bucket}/${key.split("/").map(encodeURIComponent).join("/")}?X-Amz-Expires=${expiresSec}`;
  const signed = await aws.sign(target, { method: "PUT", aws: { signQuery: true, allHeaders: false } });
  return signed.url;
}

const XML_ENTITIES: Record<string, string> = { "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'", "&amp;": "&" };

function decodeXml(s: string): string {
  // Accepts: the five XML entities, as in "a&amp;b". Rejects: other text, as in "a&b".
  // https://regex101.com/?regex=%26(%3F%3Alt%7Cgt%7Cquot%7Capos%7Camp)%3B&flags=g&testString=a%26amp%3Bb
  return s.replace(/&(?:lt|gt|quot|apos|amp);/g, (m) => XML_ENTITIES[m] ?? m);
}

// ---------------------------------------------------------------------------

let current: Driver | null = null;

function driver(): Driver {
  if (!current) {
    const cfg = s3Config();
    current = cfg ? s3Driver(cfg) : disk;
  }
  return current;
}

/** "s3" or "disk", for the settings page and the copy script. */
export function storageKind(): Driver["name"] {
  return driver().name;
}

export async function putFile(key: string, data: Buffer): Promise<void> {
  await driver().put(key, data);
}

export async function getFile(key: string): Promise<Buffer> {
  return driver().get(key);
}

export async function deleteFile(key: string): Promise<void> {
  await driver().remove(key);
}

/** Every key that starts with prefix. */
export async function listFiles(prefix: string): Promise<string[]> {
  return driver().list(prefix);
}

/** Size of a stored file in bytes, or null if it is not there. */
export async function fileSize(key: string): Promise<number | null> {
  return driver().size(key);
}

/** Bytes start to start + length of a stored file. */
export async function getFileRange(key: string, start: number, length: number): Promise<Buffer> {
  return driver().range(key, start, length);
}

/** With cloud storage, a link the browser uploads to directly. Null with local disk (upload through the app). */
export async function presignUpload(key: string, expiresSec: number): Promise<string | null> {
  const cfg = s3Config();
  return cfg ? presignS3(cfg, key, expiresSec) : null;
}

const CORS_CHECK_KEY = "health/cors-check";
const CORS_CHECK_SECONDS = 60;

/**
 * With cloud storage: does the bucket let the browser upload from `origin`? It asks the way a
 * browser does before an upload (a CORS preflight for PUT). Null with local disk, where uploads go
 * through the app. Needs a bucket CORS rule that allows PUT from APP_URL (docs/OPERATIONS.md).
 */
export async function browserUploadsReady(origin: string): Promise<boolean | null> {
  const cfg = s3Config();
  if (!cfg) return null;
  const res = await outbound(await presignS3(cfg, CORS_CHECK_KEY, CORS_CHECK_SECONDS), {
    method: "OPTIONS",
    headers: { Origin: origin, "Access-Control-Request-Method": "PUT", "Access-Control-Request-Headers": "content-type" },
  });
  const allowOrigin = res.headers.get("access-control-allow-origin") ?? "";
  const allowMethods = (res.headers.get("access-control-allow-methods") ?? "").toUpperCase();
  return res.ok && (allowOrigin === origin || allowOrigin === "*") && allowMethods.includes("PUT");
}

export class TooLargeError extends Error {}

/**
 * Local disk only: write an upload as it arrives, without holding it in memory.
 * Stops with TooLargeError past maxBytes. Returns the number of bytes written.
 */
export async function putStream(key: string, body: ReadableStream<Uint8Array>, maxBytes: number): Promise<number> {
  const p = fullPath(key);
  await fs.mkdir(/*turbopackIgnore: true*/ path.dirname(p), { recursive: true });
  let written = 0;
  const limit = new Transform({
    transform(chunk: Buffer, _enc, done) {
      written += chunk.length;
      if (written > maxBytes) done(new TooLargeError("The file is larger than the limit."));
      else done(null, chunk);
    },
  });
  try {
    await pipeline(Readable.fromWeb(body as NodeReadableStream<Uint8Array>), limit, createWriteStream(/*turbopackIgnore: true*/ p));
    return written;
  } catch (err) {
    await fs.rm(/*turbopackIgnore: true*/ p, { force: true });
    throw err;
  }
}

/** Read straight from local disk, whatever driver is in use (for the copy script). */
export const diskStorage = { get: disk.get, list: disk.list };
