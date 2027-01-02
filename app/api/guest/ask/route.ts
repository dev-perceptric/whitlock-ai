import { withOrg } from "@/lib/db";
import { AiError, streamChat } from "@/lib/ai";
import { withSections } from "@/lib/source-sections";
import { guestRoute } from "@/lib/guests";
import { guestSources, guestVector, logActivity, questionInput } from "@/lib/spaces";
import { HttpError, json, readJson } from "@/lib/http";

const NO_OP = () => {};
const BAD_GATEWAY = 502;

async function answerFrom(...args: Parameters<typeof streamChat>): Promise<string> {
  try {
    return await streamChat(...args);
  } catch (err) {
    if (err instanceof AiError) throw new HttpError(BAD_GATEWAY, err.message);
    throw err;
  }
}

/** A guest asks a question. Only files shared into their Space are read or cited. */
export const POST = guestRoute(async (req, guest) => {
  const question = questionInput(await readJson(req));
  const vector = await guestVector(question);
  const sources = await withOrg(guest.orgId, (db) => guestSources(db, guest.spaceId, question, vector));
  const answer = await answerFrom([], question, sources, "ask", NO_OP);
  const cited = (await withSections(guest.orgId, sources)).map((s) => ({ n: s.n, documentId: s.documentId, filename: s.filename, page: s.page, section: s.section, text: s.text }));
  const id = await withOrg(guest.orgId, async (db) => {
    const r = await db.query<{ id: string }>(
      "INSERT INTO space_questions (org_id, space_id, guest_id, question, answer, sources) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
      [guest.orgId, guest.spaceId, guest.guestId, question, answer, JSON.stringify(cited)],
    );
    await logActivity(db, guest.orgId, guest.spaceId, { guestId: guest.guestId }, "question.asked", question);
    return r.rows[0].id;
  });
  return json({ id, answer, sources: cited });
});
