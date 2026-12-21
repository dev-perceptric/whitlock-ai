import { draftDemandSection } from "@/lib/matters";
import type { DemandTone } from "@/lib/ai";
import { HttpError, json, readJson, route, str } from "@/lib/http";

export const maxDuration = 300;

const TONES: DemandTone[] = ["standard", "persuasive", "concise"];

/** Draft or redraft one section with the AI, in a chosen tone and with an optional instruction. */
export const POST = route<{ id: string }>(async (req, ctx, { id }) => {
  const body = await readJson(req);
  const tone = TONES.includes(body.tone as DemandTone) ? (body.tone as DemandTone) : "standard";
  const instruction = str(body.instruction, "Instruction", 1000, false);
  const result = await draftDemandSection(ctx.org.id, ctx.user.id, id, tone, instruction);
  if (!result) throw new HttpError(404, "Section not found.");
  return json(result);
});
