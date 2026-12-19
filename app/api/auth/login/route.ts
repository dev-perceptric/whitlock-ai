import { cookies } from "next/headers";
import { normalizeEmail, startSession, verifyPassword } from "@/lib/auth";
import { query, withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { needsCode, startChallenge } from "@/lib/accounts";
import { passwordBlocked } from "@/lib/sso";
import { checkLimit, clearFailures, clientIp, recordFailure, signInKeys } from "@/lib/ratelimit";
import { checkOrigin, errorResponse, HttpError, json, readJson } from "@/lib/http";

// A real hash, so a wrong email takes as long as a wrong password.
const DUMMY_HASH = "$2b$12$6KSFFnIwOHfNfESEPBFEZu40s4onQHmBPVAlsYLUdosdgN5NhNtRy";
const UNAUTHORIZED = 401;
const FORBIDDEN = 403;
const MFA_COOKIE = "wl_mfa";
const CHALLENGE_SECONDS = 600;

export async function POST(req: Request) {
  try {
    checkOrigin(req);
    const body = await readJson(req);
    const email = normalizeEmail(typeof body.email === "string" ? body.email : "");
    const password = typeof body.password === "string" ? body.password : "";
    const keys = signInKeys(email, clientIp(req.headers));
    await checkLimit(keys);
    const rows = await query<{ id: string; password_hash: string }>("SELECT id, password_hash FROM users WHERE email = $1", [email]);
    const user = rows[0];
    const ok = await verifyPassword(password, user?.password_hash ?? DUMMY_HASH);
    if (!user || !ok) {
      await recordFailure(keys);
      throw new HttpError(UNAUTHORIZED, "Wrong email or password.");
    }
    await clearFailures([keys[0]]);
    const orgs = await query<{ org_id: string }>("SELECT org_id FROM memberships WHERE user_id = $1 ORDER BY created_at LIMIT 1", [user.id]);
    if (!orgs.length) throw new HttpError(FORBIDDEN, "This account is not part of any firm.");
    if (await passwordBlocked(user.id, orgs[0].org_id)) throw new HttpError(FORBIDDEN, "Your firm signs in with single sign-on. Use the SSO button above.");
    if (await needsCode(user.id)) {
      const token = await startChallenge(user.id, orgs[0].org_id);
      const jar = await cookies();
      jar.set(MFA_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/api/auth", maxAge: CHALLENGE_SECONDS });
      return json({ needCode: true });
    }
    await startSession(user.id, orgs[0].org_id);
    await withOrg(orgs[0].org_id, (db) => audit(db, orgs[0].org_id, user.id, "user.signed_in"));
    return json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
