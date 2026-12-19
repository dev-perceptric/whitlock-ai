import { NextResponse } from "next/server";
import { startSession } from "@/lib/auth";
import { isUuid } from "@/lib/db";
import { finishSaml } from "@/lib/sso";
import { safeNext } from "@/lib/safe-next";

const SEE_OTHER = 303;

/**
 * The firm's SAML provider posts the signed response here. It comes from the provider's
 * site, so there is no origin check: the signature, audience, time and one-use checks protect it.
 */
export async function POST(req: Request, { params }: { params: Promise<{ orgId: string }> }) {
  const { orgId } = await params;
  const form = await req.formData().catch(() => null);
  const samlResponse = form?.get("SAMLResponse");
  const next = safeNext(form?.get("RelayState"));
  try {
    if (!isUuid(orgId) || typeof samlResponse !== "string") throw new Error("The sign-in response was missing.");
    const { userId } = await finishSaml(orgId, samlResponse);
    await startSession(userId, orgId, { sso: true });
    return NextResponse.redirect(new URL(next, req.url), SEE_OTHER);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Sign-in failed.";
    return NextResponse.redirect(new URL(`/sso?error=${encodeURIComponent(message)}`, req.url), SEE_OTHER);
  }
}
