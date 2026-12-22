import "server-only";
import path from "node:path";
import JSZip from "jszip";
import { requireDoc, requireFolder } from "./access";
import { audit } from "./audit";
import { withOrg } from "./db";
import { BAD_REQUEST, HttpError } from "./errors";
import { getFile } from "./storage";
import { safeName, uniquePath } from "./zip-names";

// Everyday file work in a Vault: rename, and download several files at once.

const NAME_MAX = 200;
const MAX_ZIP_FILES = 500;
/** The zip is built in memory, so it stays small. Bigger downloads go through the firm's full export. */
const MAX_ZIP_BYTES = 200 * 1024 * 1024;

const tidy = (name: string) => name.split("\u0000").join("").trim().split(/\s+/).join(" ").slice(0, NAME_MAX);

/** Rename a file. Its extension stays, because it says how the file is read and opened. */
export async function renameDocument(orgId: string, userId: string, id: string, name: string): Promise<string> {
  return withOrg(orgId, async (db) => {
    await requireDoc(db, userId, id, "edit");
    const old = (await db.query<{ filename: string }>("SELECT filename FROM documents WHERE id = $1", [id])).rows[0].filename;
    const ext = path.extname(old);
    const typed = tidy(name);
    const base = (ext && typed.toLowerCase().endsWith(ext.toLowerCase()) ? typed.slice(0, -ext.length) : typed).trim();
    if (!base) throw new HttpError(BAD_REQUEST, "Please give the file a name.");
    const next = `${base}${ext}`;
    await db.query("UPDATE documents SET filename = $2 WHERE id = $1", [id, next]);
    await audit(db, orgId, userId, "document.renamed", next, { documentId: id, from: old });
    return next;
  });
}

export async function renameFolder(orgId: string, userId: string, id: string, name: string): Promise<string> {
  const next = tidy(name);
  if (!next) throw new HttpError(BAD_REQUEST, "Please give the folder a name.");
  return withOrg(orgId, async (db) => {
    const old = await requireFolder(db, userId, id, "edit");
    await db.query("UPDATE folders SET name = $2 WHERE id = $1", [id, next]);
    await audit(db, orgId, userId, "folder.renamed", next, { folderId: id, from: old.name });
    return next;
  });
}

/** One zip with the picked files. Every file's access is checked, and one refusal stops the whole zip. */
export async function zipDocuments(orgId: string, userId: string, picked: string[]): Promise<Buffer> {
  const ids = Array.from(new Set(picked));
  if (!ids.length) throw new HttpError(BAD_REQUEST, "Please pick at least one file.");
  if (ids.length > MAX_ZIP_FILES) throw new HttpError(BAD_REQUEST, `Please pick up to ${MAX_ZIP_FILES} files at a time.`);
  const rows = await withOrg(orgId, async (db) => {
    for (const id of ids) await requireDoc(db, userId, id, "see");
    const r = await db.query<{ filename: string; storage_key: string; size_bytes: number }>("SELECT filename, storage_key, size_bytes FROM documents WHERE id = ANY($1::uuid[]) AND storage_key <> '' ORDER BY filename, id", [ids]);
    if (r.rows.reduce((n, d) => n + Number(d.size_bytes), 0) > MAX_ZIP_BYTES) throw new HttpError(BAD_REQUEST, "These files are over 200 MB together. Please pick fewer at a time.");
    await audit(db, orgId, userId, "document.zip", `${r.rows.length} ${r.rows.length === 1 ? "file" : "files"}`, { documentIds: ids });
    return r.rows;
  });
  const used = new Map<string, number>();
  const zip = new JSZip();
  for (const d of rows) zip.file(uniquePath(used, safeName(d.filename)), await getFile(d.storage_key));
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
