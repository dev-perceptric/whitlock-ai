import { switchOrg } from "@/lib/auth";
import { HttpError, json, readJson, route } from "@/lib/http";

export const POST = route(async (req, ctx) => {
  const body = await readJson(req);
  const ok = await switchOrg(ctx, String(body.orgId ?? ""));
  if (!ok) throw new HttpError(404, "Firm not found.");
  return json({ ok: true });
}, { always: true });
