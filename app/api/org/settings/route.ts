import { getFirmSettings, setFirmSettings } from "@/lib/orgs";
import { json, readJson, route } from "@/lib/http";

/** Firm switches for outside sources. Only owners and admins can change them. */
export const PATCH = route(
  async (req, ctx) => {
    const body = await readJson(req);
    const now = await getFirmSettings(ctx.org.id);
    const next = {
      web: typeof body.web === "boolean" ? body.web : now.web,
      edgar: typeof body.edgar === "boolean" ? body.edgar : now.edgar,
    };
    await setFirmSettings(ctx.org.id, ctx.user.id, next);
    return json(next);
  },
  { admin: true },
);
