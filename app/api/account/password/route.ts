import { verifyPassword } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { changePassword } from "@/lib/accounts";
import { json, readJson, route } from "@/lib/http";

/** Change your password. Your other sign-ins end. */
export const POST = route(async (req, ctx) => {
  const body = await readJson(req);
  await changePassword(ctx.user.id, ctx.sessionHash, typeof body.current === "string" ? body.current : "", typeof body.password === "string" ? body.password : "", verifyPassword);
  await withOrg(ctx.org.id, (db) => audit(db, ctx.org.id, ctx.user.id, "user.password_changed"));
  return json({ ok: true });
}, { always: true });
