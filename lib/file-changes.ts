import "server-only";
import { requireDoc } from "./access";
import { audit } from "./audit";
import { isUuid, withOrg } from "./db";
import { DOCX_MIME } from "./docx";
import { BAD_REQUEST, HttpError, notFound } from "./errors";
import { getFile } from "./storage";
import { settleChanges, trackedChanges, type Decision, type TrackedChange } from "./tracked-changes";
import { uploadVersion } from "./versions";

type WordFile = { filename: string; mime_type: string; storage_key: string; version: number };

async function wordFile(orgId: string, userId: string, documentId: string, need: "see" | "edit"): Promise<WordFile> {
  if (!isUuid(documentId)) throw notFound("Document");
  const doc = await withOrg(orgId, async (db) => {
    await requireDoc(db, userId, documentId, need);
    return (await db.query<WordFile>("SELECT filename, mime_type, storage_key, version FROM documents WHERE id = $1 AND status = 'ready'", [documentId])).rows[0];
  });
  if (!doc) throw notFound("Document");
  return doc;
}

/** The tracked changes in the current version of a Word file. Other files have none. */
export async function listChanges(orgId: string, userId: string, documentId: string): Promise<{ version: number; changes: TrackedChange[] }> {
  const doc = await wordFile(orgId, userId, documentId, "see");
  if (doc.mime_type !== DOCX_MIME) return { version: doc.version, changes: [] };
  return { version: doc.version, ...(await trackedChanges(await getFile(doc.storage_key))) };
}

/** Accept or reject the picked changes. `save` keeps the result as a new version of the file. */
export async function settle(orgId: string, userId: string, documentId: string, version: number, decisions: Decision[], save: boolean) {
  const doc = await wordFile(orgId, userId, documentId, save ? "edit" : "see");
  if (doc.mime_type !== DOCX_MIME) throw new HttpError(BAD_REQUEST, "Only Word files have tracked changes.");
  if (doc.version !== version) throw new HttpError(BAD_REQUEST, "This file has a new version. Please open it again.");
  const { file, settled } = await settleChanges(await getFile(doc.storage_key), decisions);
  const saved = save ? await uploadVersion(orgId, userId, documentId, new File([new Uint8Array(file)], doc.filename, { type: DOCX_MIME })) : null;
  await withOrg(orgId, (db) =>
    audit(db, orgId, userId, "changes.settled", doc.filename, { documentId, accepted: decisions.filter((d) => d.accept).length, rejected: decisions.filter((d) => !d.accept).length, settled, saved: save }),
  );
  return { file, filename: doc.filename, version: saved?.version ?? null };
}
