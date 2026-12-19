import "server-only";
import { documentAccess, type DocRow } from "./access";
import { isUuid, withOrg } from "./db";
import { DOCX_MIME, textToDocx } from "./docx";
import { notFound } from "./errors";
import { getFile } from "./storage";
import { getDocumentPages } from "./vaults";

/**
 * The Word file to redline for a Vault document. Word files are used as they
 * are. Other files (PDF, text) become a simple Word file of their text first.
 */
export async function redlineSource(orgId: string, userId: string, documentId: string): Promise<{ doc: DocRow; file: Buffer; canEdit: boolean }> {
  if (!isUuid(documentId)) throw notFound("Document");
  const found = await withOrg(orgId, async (db) => {
    const da = await documentAccess(db, userId, documentId);
    if (!da || da.doc.status !== "ready") return null;
    const pages = da.doc.mime_type === DOCX_MIME ? [] : await getDocumentPages(db, documentId);
    return { ...da, pages };
  });
  if (!found) throw notFound("Document");
  const file = found.doc.mime_type === DOCX_MIME ? await getFile(found.doc.storage_key) : await textToDocx(found.pages, found.doc.filename);
  return { doc: found.doc, file, canEdit: found.access.edit };
}

// A file extension. In "Lease.pdf" it matches ".pdf"; rejects "Lease".
// Test: https://regex101.com/?flavor=javascript&regex=%5C.%5B%5E.%5D%2B%24&testString=Lease.pdf
const EXT_RE = /\.[^.]+$/;

export function redlineName(filename: string): string {
  return `${filename.replace(EXT_RE, "")} (Whitlock redline).docx`;
}
