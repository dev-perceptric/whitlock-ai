// Copies every file from local disk (STORAGE_DIR) to cloud storage (S3_* settings).
// Run once after setting S3_BUCKET, before starting the app with it:
//   docker compose -p whitlock exec app node scripts/copy-storage.ts
// Files already in the bucket with the same size are skipped, so it is safe to run again.
import fs from "node:fs/promises";
import path from "node:path";
import { AwsClient } from "aws4fetch";

const root = path.resolve(process.env.STORAGE_DIR ?? "./storage");
const bucket = process.env.S3_BUCKET;
const region = process.env.S3_REGION || "auto";
const endpoint = (process.env.S3_ENDPOINT || `https://s3.${region}.amazonaws.com`).replace(/\/+$/, "");
if (!bucket || !process.env.S3_ACCESS_KEY_ID || !process.env.S3_SECRET_ACCESS_KEY) {
  console.error("Set S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY first.");
  process.exit(1);
}
const aws = new AwsClient({
  accessKeyId: process.env.S3_ACCESS_KEY_ID,
  secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
  region,
  service: "s3",
});
const url = (key: string) => `${endpoint}/${bucket}/${key.split("/").map(encodeURIComponent).join("/")}`;

async function walk(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  const nested = await Promise.all(entries.map((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)])));
  return nested.flat();
}

async function copy(file: string): Promise<"copied" | "skipped"> {
  const key = path.relative(root, file).split(path.sep).join("/");
  const data = await fs.readFile(file);
  const head = await aws.fetch(url(key), { method: "HEAD" });
  if (head.ok && Number(head.headers.get("content-length")) === data.length) return "skipped";
  const res = await aws.fetch(url(key), { method: "PUT", body: new Uint8Array(data) });
  if (!res.ok) throw new Error(`${key}: upload failed (${res.status}) ${await res.text()}`);
  return "copied";
}

const files = (await walk(root)).filter((f) => path.relative(root, f).startsWith("org/"));
const results = await files.reduce<Promise<string[]>>(async (prev, f) => [...(await prev), await copy(f)], Promise.resolve([]));
const copied = results.filter((r) => r === "copied").length;
console.log(`Done: ${copied} copied, ${results.length - copied} already there, ${files.length} files in ${root}.`);
