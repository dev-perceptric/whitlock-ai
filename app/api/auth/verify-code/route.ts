import { cookies } from "next/headers";
import { startSession } from "@/lib/auth";
import { withOrg } from "@/lib/db";
import { audit } from "@/lib/audit";
import { finishChallenge } from "@/lib/accounts";
import { checkOrigin, errorResponse, HttpError, json, readJson } from "@/lib/http";

const MFA_COOKIE = "wl_mfa";
const UNAUTHORIZED = 401;

/** Second step of sign-in: the 6-digit code or a backup code. */
export async function POST(req: Request) {
  try {
    checkOrigin(req);
    const body = await readJson(req);
    const jar = await cookies();
    const token = jar.get(MFA_COOKIE)?.value;
    if (!token) throw new HttpError(UNAUTHORIZED, "This sign-in timed out. Enter your password again.");
    const { userId, orgId } = await finishChallenge(token, typeof body.code === "string" ? body.code : "");
    jar.delete({ name: MFA_COOKIE, path: "/api/auth" });
    await startSession(userId, orgId, { mfaOk: true });
    if (orgId) await withOrg(orgId, (db) => audit(db, orgId, userId, "user.signed_in", "with two-step code"));
    return json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
