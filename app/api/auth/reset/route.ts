import { resetPassword } from "@/lib/accounts";
import { checkLimit, clientIp, recordFailure } from "@/lib/ratelimit";
import { checkOrigin, errorResponse, json, readJson } from "@/lib/http";

/** Set a new password from a reset link. Every other sign-in ends. */
export async function POST(req: Request) {
  try {
    checkOrigin(req);
    const body = await readJson(req);
    const keys = [`link-ip:${clientIp(req.headers)}`];
    await checkLimit(keys);
    try {
      await resetPassword(typeof body.token === "string" ? body.token : "", typeof body.password === "string" ? body.password : "");
    } catch (err) {
      await recordFailure(keys);
      throw err;
    }
    return json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
