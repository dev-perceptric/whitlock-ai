import { audit } from "@/lib/audit";
import { withOrg } from "@/lib/db";
import { getProfile, profileInput, saveProfile } from "@/lib/firm-profile";
import { json, readJson, route } from "@/lib/http";

/** The firm profile that goes with every AI prompt. Everyone can read it. */
export const GET = route(async (_req, ctx) => json(await withOrg(ctx.org.id, (db) => getProfile(db))));

/** Admins change it. */
export const PUT = route(
  async (req, ctx) => {
    const input = profileInput(await readJson(req));
    await withOrg(ctx.org.id, async (db) => {
      await saveProfile(db, ctx.org.id, ctx.user.id, input);
      await audit(db, ctx.org.id, ctx.user.id, "firm.profile_updated", ctx.org.name, { usualSide: input.usual_side, memoryOn: input.memory_on });
    });
    return json({ ok: true });
  },
  { admin: true },
);
