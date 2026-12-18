import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { isUuid } from "./db";

// Files live on local disk under STORAGE_DIR, one folder per firm:
//   {STORAGE_DIR}/org/{org_id}/{document_id}
// Swap this module for S3/R2 in production (see docs/PLAN.md).

function root(): string {
  return path.resolve(/*turbopackIgnore: true*/ process.env.STORAGE_DIR ?? "./storage");
}

export function storageKey(orgId: string, documentId: string): string {
  if (!isUuid(orgId) || !isUuid(documentId)) throw new Error("storageKey: invalid id");
  return `org/${orgId}/${documentId}`;
}

function fullPath(key: string): string {
  const p = path.resolve(/*turbopackIgnore: true*/ root(), key);
  if (!p.startsWith(root() + path.sep)) throw new Error("storage: path escapes storage root");
  return p;
}

export async function putFile(key: string, data: Buffer): Promise<void> {
  const p = fullPath(key);
  await fs.mkdir(/*turbopackIgnore: true*/ path.dirname(p), { recursive: true });
  await fs.writeFile(/*turbopackIgnore: true*/ p, data);
}

export async function getFile(key: string): Promise<Buffer> {
  return fs.readFile(/*turbopackIgnore: true*/ fullPath(key));
}

export async function deleteFile(key: string): Promise<void> {
  await fs.rm(/*turbopackIgnore: true*/ fullPath(key), { force: true });
}
