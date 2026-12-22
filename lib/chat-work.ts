import "server-only";
import { audit } from "./audit";
import type { Card } from "./chat-answer";
import { isUuid, withOrg } from "./db";
import { notFound } from "./errors";
import { reviewDocument, type ReviewOptions } from "./playbook-ai";
import { ruleStats, sortByChoices } from "./playbook-choices";
import { getPlaybook, saveReview } from "./playbooks";
import { docxParagraphs, type Edit, type PlannedEdit } from "./redline";
import { redlineSource } from "./redline-source";
import { snapFind } from "./textmatch";
import { inScope } from "./usage";

// Work on a file that a chat or a button can start. Nothing here changes the file.

/** Check one file against a playbook and keep the result with the file. */
export async function checkPlaybook(orgId: string, userId: string, playbookId: string, documentId: string, options: ReviewOptions = {}) {
  const pb = isUuid(playbookId) ? await withOrg(orgId, (db) => getPlaybook(db, playbookId)) : null;
  if (!pb) throw notFound("Playbook");
  const { doc, file } = await redlineSource(orgId, userId, documentId);
  const paragraphs = await docxParagraphs(file);
  const found = await inScope({ documentId: doc.id }, () => reviewDocument(pb.rules.map((r) => ({ ...r, id: r.id ?? "" })), doc.filename, paragraphs, options));
  const results = sortByChoices(found, await withOrg(orgId, (db) => ruleStats(db, pb.id)));
  const reviewId = await withOrg(orgId, async (db) => {
    const id = await saveReview(db, orgId, userId, pb, doc.id, results);
    const fails = results.filter((r) => r.status === "fails" || r.status === "missing").length;
    await audit(db, orgId, userId, "playbook.reviewed", doc.filename, { playbookId: pb.id, documentId: doc.id, reviewId: id, fails });
    return id;
  });
  const card: Card = { kind: "playbook", documentId: doc.id, vaultId: doc.vault_id, filename: doc.filename, playbookId: pb.id, playbook: pb.name, results };
  return { reviewId, results, card };
}

/** Match proposed edits to the file's own wording. `missed` are the ones whose text is not in one paragraph of the file. */
export async function suggestEdits(orgId: string, userId: string, documentId: string, proposed: Edit[]) {
  const { doc, file } = await redlineSource(orgId, userId, documentId);
  const paragraphs = await docxParagraphs(file);
  const real = proposed.filter((e) => e.find.trim() && e.find !== e.replace).map((e): PlannedEdit => {
    const find = snapFind(paragraphs, e.find);
    return { ...e, find: find ?? e.find, found: !!find };
  });
  const edits = real.filter((e) => e.found);
  await withOrg(orgId, (db) => audit(db, orgId, userId, "redline.planned", doc.filename, { documentId: doc.id, edits: edits.length }));
  return { file: { documentId: doc.id, vaultId: doc.vault_id, filename: doc.filename }, paragraphs, edits, missed: real.filter((e) => !e.found) };
}
