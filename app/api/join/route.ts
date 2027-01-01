import { endSession, getSignedIn, startSession } from "@/lib/auth";
import { query } from "@/lib/db";
import { acceptMemberInvite } from "@/lib/accounts";
import { checkLimit, clientIp, recordFailure } from "@/lib/ratelimit";
import { checkOrigin, errorResponse, json, readJson } from "@/lib/http";

/** Accept an invite to join a firm. */
export async function POST(req: Request) {
  try {
    checkOrigin(req);
    const body = await readJson(req);
    const keys = [`link-ip:${clientIp(req.headers)}`];
    await checkLimit(keys);
    const signedIn = await getSignedIn();
    const accept = async () => {
      try {
        return await acceptMemberInvite(typeof body.token === "string" ? body.token : "", signedIn?.user ?? null, body);
      } catch (err) {
        await recordFailure(keys);
        throw err;
      }
    };
    const result = await accept();
    if (signedIn?.user.id === result.userId) {
      await query("UPDATE sessions SET active_org = $1 WHERE token_hash = $2", [result.orgId, signedIn.sessionHash]);
    } else {
      // A new person joined in a browser where someone else was signed in.
      if (signedIn) await endSession();
      await startSession(result.userId, result.orgId);
    }
    return json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
