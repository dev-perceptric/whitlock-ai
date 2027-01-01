import { NextResponse } from "next/server";
import { checkOrigin } from "@/lib/http";
import { setGuestCookie } from "@/lib/guests";
import { redeemInvite } from "@/lib/spaces";
import { checkLimit, clientIp, recordFailure } from "@/lib/ratelimit";

const SEE_OTHER = 303;

/** Use a one-time invite link (posted from the /invite page) and open the Space. */
export async function POST(req: Request) {
  const base = new URL(req.url);
  try {
    checkOrigin(req);
    const keys = [`guest-ip:${clientIp(req.headers)}`];
    await checkLimit(keys);
    const form = await req.formData();
    const result = await redeemInvite(String(form.get("token") ?? ""));
    if (!result) await recordFailure(keys);
    if (!result) return NextResponse.redirect(new URL("/invite/used", base), SEE_OTHER);
    await setGuestCookie(result.spaceId, result.sessionToken, result.expires);
    return NextResponse.redirect(new URL(`/space/${result.spaceId}`, base), SEE_OTHER);
  } catch {
    return NextResponse.redirect(new URL("/invite/used", base), SEE_OTHER);
  }
}
