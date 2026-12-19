import { normalizeEmail, startSession, verifyPassword } from "@/lib/auth";
import { query, withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { checkOrigin, errorResponse, HttpError, json, readJson } from "@/lib/http";

// A real hash, so a wrong email takes as long as a wrong password.
const DUMMY_HASH = "$2b$12$6KSFFnIwOHfNfESEPBFEZu40s4onQHmBPVAlsYLUdosdgN5NhNtRy";

export async function POST(req: Request) {
  try {
    checkOrigin(req);
    const body = await readJson(req);
    const email = normalizeEmail(typeof body.email === "string" ? body.email : "");
    const password = typeof body.password === "string" ? body.password : "";
    const rows = await query<{ id: string; password_hash: string }>(
      "SELECT id, password_hash FROM users WHERE email = $1",
      [email],
    );
    const user = rows[0];
    const ok = await verifyPassword(password, user?.password_hash ?? DUMMY_HASH);
    if (!user || !ok) throw new HttpError(401, "Wrong email or password.");
    const orgs = await query<{ org_id: string }>(
      "SELECT org_id FROM memberships WHERE user_id = $1 ORDER BY created_at LIMIT 1",
      [user.id],
    );
    if (!orgs.length) throw new HttpError(403, "This account is not part of any firm.");
    await startSession(user.id, orgs[0].org_id);
    await withOrg(orgs[0].org_id, (db) => audit(db, orgs[0].org_id, user.id, "user.signed_in"));
    return json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
