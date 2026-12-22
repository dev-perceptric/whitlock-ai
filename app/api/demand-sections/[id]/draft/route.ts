import { draftDemandSection } from "@/lib/demand";
import { TONES } from "@/lib/demand-check";
import { json, readJson, route } from "@/lib/http";

export const maxDuration = 300;

/** Draft or redraft one section of a demand letter from the case's facts. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const section = await draftDemandSection(ctx.org.id, ctx.user.id, id, {
    tone: TONES.find((t) => t === body.tone) ?? "standard",
    instruction: typeof body.instruction === "string" ? body.instruction : "",
    revision: Number(body.revision),
  });
  return json({ section });
});
