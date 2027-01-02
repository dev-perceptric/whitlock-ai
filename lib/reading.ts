import "server-only";
import { documentAccess } from "./access";
import { audit } from "./audit";
import { withOrg } from "./db";
import { DOCX_MIME, textToDocx } from "./docx";
import { BAD_REQUEST, CONFLICT, HttpError, notFound } from "./errors";
import { readWordFile } from "./parse";
import { getFile } from "./storage";
import { getDocumentPages, ingestFile } from "./vaults";
import { saveVersion, versionPages } from "./versions";
import { applyTyped, type Added, type Typed } from "./word-edit";
import { textBlocks, type Block } from "./word-text";

const PDF_MIME = "application/pdf";
// A file's ending. In "Lease.pdf" it matches ".pdf"; rejects "Lease".
// https://regex101.com/?regex=%5C.%5B%5E.%5D%2B%24&testString=Lease.pdf
const ENDING = /\.[^.]+$/;

export type Reading = {
  version: number;
  blocks: Block[];
  /** Whether page numbers are the file's own. Word files that Word never laid out have none. */
  paged: boolean;
  /** "text": type in it here. "copy": make an editable Word copy first. null: read only. */
  edit: "text" | "copy" | null;
};

const CAN_COPY = [PDF_MIME, "text/plain", "text/markdown"];

/** A file laid out for reading: headings, clause numbers and tables. */
export async function readDocument(orgId: string, userId: string, documentId: string, version: number | null): Promise<Reading> {
  const found = await withOrg(orgId, async (db) => {
    const da = await documentAccess(db, userId, documentId);
    if (!da) return null;
    const old = version !== null && version !== da.doc.version;
    const r = old ? await db.query<{ mime_type: string; storage_key: string }>("SELECT mime_type, storage_key FROM document_versions WHERE document_id = $1 AND version = $2", [documentId, version]) : null;
    const file = r ? r.rows[0] : da.doc;
    if (!file) return null;
    return { ...file, old, version: version ?? da.doc.version, ready: da.doc.status === "ready", canEdit: da.access.edit, pages: old ? ((await versionPages(db, documentId, version)) ?? []) : await getDocumentPages(db, documentId) };
  });
  if (!found) throw notFound("Document");
  const open = found.canEdit && found.ready && !found.old;
  if (found.mime_type === DOCX_MIME) {
    const word = await getFile(found.storage_key).then(readWordFile).catch((err: unknown) => {
      console.warn("reading view", err);
      return null;
    });
    if (word) return { version: found.version, ...word, edit: open ? "text" : null };
  }
  const isPdf = found.mime_type === PDF_MIME;
  return { version: found.version, blocks: textBlocks(found.pages, isPdf), paged: isPdf, edit: open && CAN_COPY.includes(found.mime_type) ? "copy" : null };
}

/** Save what a person typed as a new version, with each change tracked in their name. */
export async function saveTyped(orgId: string, user: { id: string; name: string }, documentId: string, version: number, typed: Typed[], added: Added[]): Promise<{ version: number }> {
  const doc = await withOrg(orgId, async (db) => (await documentAccess(db, user.id, documentId))?.doc ?? null);
  if (!doc) throw notFound("Document");
  if (doc.mime_type !== DOCX_MIME) throw new HttpError(BAD_REQUEST, "Only Word files can be edited here. Make a Word copy of this file first.");
  if (doc.version !== version) throw new HttpError(CONFLICT, "Someone saved a newer version of this file while you were editing. Copy your edits, then open it again.");
  const file = await applyTyped(await getFile(doc.storage_key), typed, added, user.name);
  const saved = await saveVersion(orgId, user.id, documentId, doc.filename, file, version);
  await withOrg(orgId, (db) => audit(db, orgId, user.id, "document.edited", doc.filename, { documentId, version: saved.version, edits: typed.length + added.reduce((n, a) => n + a.texts.length, 0) }));
  return saved;
}

/** A Word file with the words of a PDF or text file, saved next to it, so it can be edited. */
export async function makeWordCopy(orgId: string, userId: string, documentId: string): Promise<{ documentId: string; vaultId: string }> {
  const found = await withOrg(orgId, async (db) => {
    const da = await documentAccess(db, userId, documentId);
    return da && { ...da, pages: await getDocumentPages(db, documentId) };
  });
  if (!found) throw notFound("Document");
  const { doc, pages } = found;
  if (!CAN_COPY.includes(doc.mime_type)) throw new HttpError(BAD_REQUEST, "Whitlock can make a Word copy of PDF and text files only.");
  const blocks = textBlocks(pages, doc.mime_type === PDF_MIME);
  if (!blocks.length) throw new HttpError(BAD_REQUEST, "This file has no text to copy. It may be a scan that Whitlock hasn't read.");
  const name = `${doc.filename.replace(ENDING, "")} (Word copy).docx`;
  const data = await textToDocx([blocks.map((b) => b.text).join("\n")], name);
  const r = await ingestFile(orgId, userId, doc.vault_id, new File([new Uint8Array(data)], name, { type: DOCX_MIME }), doc.folder_id);
  if (!r.ok || !r.documentId) throw new HttpError(BAD_REQUEST, r.error ?? "Could not make the Word copy.");
  await withOrg(orgId, (db) => audit(db, orgId, userId, "document.word_copy", doc.filename, { documentId, copyId: r.documentId }));
  return { documentId: r.documentId, vaultId: doc.vault_id };
}
