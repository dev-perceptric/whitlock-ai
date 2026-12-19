import { appUrl, checkEmail, requestReset } from "@/lib/accounts";
import { checkLimit, clientIp, recordFailure } from "@/lib/ratelimit";
import { checkOrigin, errorResponse, json, readJson } from "@/lib/http";

/** Email a reset link. The answer is the same whether or not the account exists. */
export async function POST(req: Request) {
  try {
    checkOrigin(req);
    const email = checkEmail((await readJson(req)).email);
    // Each request counts, so the form cannot be used to flood someone's inbox.
    const keys = [`reset:${email}`, `reset-ip:${clientIp(req.headers)}`];
    await checkLimit(keys);
    await recordFailure(keys);
    await requestReset(email, appUrl(req));
    return json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
