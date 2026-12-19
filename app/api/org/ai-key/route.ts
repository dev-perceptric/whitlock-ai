import { audit } from "@/lib/audit";
import { withOrg } from "@/lib/db";
import { firmAiView, removeFirmAi, setFirmAi } from "@/lib/firm-ai";
import { json, readJson, route } from "@/lib/http";

/** Admins: whether the firm uses its own Anthropic key, and its last 4 characters. */
export const GET = route(async (_req, ctx) => json(await firmAiView(ctx.org.id)), { admin: true });

/** Owner: save the firm's own Anthropic key (checked with Anthropic first) and its zero retention setting. */
export const PUT = route(
  async (req, ctx) => {
    const body = await readJson(req);
    const key = typeof body.key === "string" ? body.key : "";
    const view = await setFirmAi(ctx.org.id, ctx.user.id, { key, zdr: body.zdr === true });
    await withOrg(ctx.org.id, (db) => audit(db, ctx.org.id, ctx.user.id, key ? "ai_key.set" : "ai_key.zdr", key ? `Own Anthropic key ending ${view.hint}` : `Zero retention ${view.zdr ? "on" : "off"}`, { zdr: view.zdr }));
    return json(view);
  },
  { owner: true, always: true },
);

/** Owner: stop using the firm's own key. AI goes back to Whitlock's key and plan allowance. */
export const DELETE = route(
  async (_req, ctx) => {
    const view = await removeFirmAi(ctx.org.id);
    await withOrg(ctx.org.id, (db) => audit(db, ctx.org.id, ctx.user.id, "ai_key.removed", "Own Anthropic key removed"));
    return json(view);
  },
  { owner: true, always: true },
);
