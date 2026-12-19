import "server-only";
import fs from "node:fs/promises";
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
  const fail = async (what: string, res: Response): Promise<never> => {
    throw new Error(`Storage ${what} failed (${res.status}): ${(await res.text()).slice(0, ERROR_TEXT_MAX)}`);
  };
  const listPage = async (prefix: string, token: string): Promise<string[]> => {
    const q = new URLSearchParams({ "list-type": "2", prefix });
    if (token) q.set("continuation-token", token);
    const res = await aws.fetch(`${cfg.endpoint}/${cfg.bucket}?${q}`);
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
      const res = await aws.fetch(url(key), { method: "PUT", body: new Uint8Array(data) });
      if (!res.ok) await fail("upload", res);
    },
    get: async (key) => {
      const res = await aws.fetch(url(key));
      if (!res.ok) await fail("download", res);
      return Buffer.from(await res.arrayBuffer());
    },
    remove: async (key) => {
      const res = await aws.fetch(url(key), { method: "DELETE" });
      if (!res.ok && res.status !== HTTP_NOT_FOUND) await fail("delete", res);
    },
    list: (prefix) => listPage(prefix, ""),
  };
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

/** Read straight from local disk, whatever driver is in use (for the copy script). */
export const diskStorage = { get: disk.get, list: disk.list };
