import { removeSamlConfig, saveSamlConfig } from "@/lib/sso";
import { json, readJson, route } from "@/lib/http";

/** Save the firm's SAML provider from pasted metadata, or from URL and certificate. */
export const PUT = route(
  async (req, ctx) => {
    const saved = await saveSamlConfig(ctx.org.id, ctx.user.id, await readJson(req));
    return json({ entityId: saved.idp_entity_id, ssoUrl: saved.sso_url, enabled: saved.enabled });
  },
  { admin: true, always: true },
);

export const DELETE = route(
  async (_req, ctx) => {
    await removeSamlConfig(ctx.org.id, ctx.user.id);
    return json({ ok: true });
  },
  { owner: true, always: true },
);
