import { getSamlConfig, listDomains, setRequireSso, spAcsUrl, spEntityId, ssoSettings } from "@/lib/sso";
import { json, readJson, route } from "@/lib/http";
import { scimBase } from "@/lib/scim-route";

/** Everything on the Settings single sign-on card. Admins only. */
export const GET = route(
  async (_req, ctx) => {
    const [domains, saml, settings] = await Promise.all([listDomains(ctx.org.id), getSamlConfig(ctx.org.id), ssoSettings(ctx.org.id)]);
    return json({
      domains,
      saml: saml ? { entityId: saml.idp_entity_id, ssoUrl: saml.sso_url, enabled: saml.enabled } : null,
      settings,
      sp: { entityId: spEntityId(ctx.org.id), acsUrl: spAcsUrl(ctx.org.id), metadataUrl: spEntityId(ctx.org.id), scimUrl: scimBase() },
      sessionSso: ctx.sso,
    });
  },
  { admin: true, always: true },
);

/** Turn "require SSO" on or off. Owners only. */
export const PATCH = route(
  async (req, ctx) => {
    const body = await readJson(req);
    return json(await setRequireSso(ctx.org.id, ctx.user.id, ctx.sso, body.requireSso === true, body.breakGlass));
  },
  { owner: true, always: true },
);
