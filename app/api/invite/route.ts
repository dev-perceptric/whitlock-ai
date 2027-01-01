import { goTo } from "@/lib/app-url";
import { checkOrigin } from "@/lib/http";
import { setGuestCookie } from "@/lib/guests";
import { redeemInvite } from "@/lib/spaces";
import { checkLimit, clientIp, recordFailure } from "@/lib/ratelimit";

/** Use a one-time invite link (posted from the /invite page) and open the Space. */
export async function POST(req: Request) {
  try {
    checkOrigin(req);
    const keys = [`guest-ip:${clientIp(req.headers)}`];
    await checkLimit(keys);
    const form = await req.formData();
    const result = await redeemInvite(String(form.get("token") ?? ""));
    if (!result) await recordFailure(keys);
    if (!result) return goTo(req, "/invite/used");
    await setGuestCookie(result.spaceId, result.sessionToken, result.expires);
    return goTo(req, `/space/${result.spaceId}`);
  } catch {
    return goTo(req, "/invite/used");
  }
}
