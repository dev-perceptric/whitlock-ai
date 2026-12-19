import { getFirmSettings, setFirmSettings, SWITCHES, type FirmSettings } from "@/lib/orgs";
import { json, readJson, route } from "@/lib/http";

/** Firm switches for outside sources and features. Only owners and admins can change them. */
export const PATCH = route(
  async (req, ctx) => {
    const body = await readJson(req);
    const now = await getFirmSettings(ctx.org.id);
    const next = Object.fromEntries(SWITCHES.map((k) => [k, typeof body[k] === "boolean" ? body[k] : now[k]])) as FirmSettings;
    await setFirmSettings(ctx.org.id, ctx.user.id, next);
    return json(next);
  },
  { admin: true },
);
