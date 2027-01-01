import { checkPlaybook } from "@/lib/chat-work";
import { isUuid } from "@/lib/db";
import { BAD_REQUEST, HttpError, json, notFound, readJson, route, str } from "@/lib/http";

export const maxDuration = 300;
const NOTES_MAX = 2000;

/** Check one document against a playbook. The result is kept with the document. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  if (!isUuid(id)) throw notFound("Playbook");
  const body = await readJson(req);
  if (!isUuid(body.documentId)) throw new HttpError(BAD_REQUEST, "Pick a document.");
  const options = { strict: body.strict === true, notes: str(body.notes, "Notes", NOTES_MAX, false) };
  const { reviewId, results, unread } = await checkPlaybook(ctx.org.id, ctx.user.id, id, body.documentId, options);
  return json({ reviewId, results, unread });
});
