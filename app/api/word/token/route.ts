import { withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { issueToken, TOKEN_HOURS } from "@/lib/addin";
import { json, route } from "@/lib/http";

/** Called from the sign-in dialog, with the normal session cookie. The token goes back to Word. */
export const POST = route(async (_req, ctx) => {
  const { token, expiresAt } = await issueToken(ctx.user.id, ctx.org.id);
  await withOrg(ctx.org.id, (db) => audit(db, ctx.org.id, ctx.user.id, "word.signed_in", "Word add-in", { hours: TOKEN_HOURS }));
  return json({ token, expiresAt });
});
