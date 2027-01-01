import { requireDoc } from "@/lib/access";
import { audit } from "@/lib/audit";
import { checkCitations } from "@/lib/citations";
import { caseLawReady } from "@/lib/case-law";
import { isUuid, withOrg } from "@/lib/db";
import { getDocumentPages } from "@/lib/vaults";
import { HttpError, json, readJson, route, str } from "@/lib/http";

export const maxDuration = 300;
/** For pasted text. A document is checked from start to end. */
const MAX_TEXT = 200_000;
const NOT_FOUND = 404;
const NOT_READY = 503;

/** Check the case citations in a document or in pasted text. */
export const POST = route(async (req, ctx) => {
  if (!(await caseLawReady())) throw new HttpError(NOT_READY, "Citation checks are not set up on this server yet. They need the case library or a CourtListener token.");
  const body = await readJson(req);
  const documentId = typeof body.documentId === "string" ? body.documentId : "";
  const doc = documentId
    ? await withOrg(ctx.org.id, async (db) => {
        if (!isUuid(documentId)) return null;
        await requireDoc(db, ctx.user.id, documentId, "see");
        const d = await db.query<{ filename: string }>("SELECT filename FROM documents WHERE id = $1", [documentId]);
        if (!d.rows.length) return null;
        const pages = await getDocumentPages(db, documentId);
        return { filename: d.rows[0].filename, text: pages.join("\n\n") };
      })
    : { filename: "", text: str(body.text, "Text", MAX_TEXT) };
  if (!doc) throw new HttpError(NOT_FOUND, "Document not found.");
  const report = await checkCitations(doc.text);
  const problems = report.citations.filter((c) => c.status !== "found" || c.support === "does_not").length;
  await withOrg(ctx.org.id, (db) =>
    audit(db, ctx.org.id, ctx.user.id, "citations.checked", doc.filename || "Pasted text", { documentId: documentId || null, citations: report.citations.length, problems }),
  );
  return json(report);
});
