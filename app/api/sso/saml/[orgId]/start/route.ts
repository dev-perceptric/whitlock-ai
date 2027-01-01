import { NextResponse } from "next/server";
import { goTo } from "@/lib/app-url";
import { isUuid } from "@/lib/db";
import { samlStartUrl } from "@/lib/sso";
import { safeNext } from "@/lib/safe-next";

const SEE_OTHER = 303;

/** Send the person to their firm's SAML provider. The page to open afterwards rides in RelayState. */
export async function GET(req: Request, { params }: { params: Promise<{ orgId: string }> }) {
  const { orgId } = await params;
  const next = safeNext(new URL(req.url).searchParams.get("next"));
  try {
    if (!isUuid(orgId)) throw new Error("Unknown firm.");
    return NextResponse.redirect(await samlStartUrl(orgId, next), SEE_OTHER);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Sign-in failed.";
    return goTo(req, `/sso?error=${encodeURIComponent(message)}`);
  }
}
