import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { goTo } from "@/lib/app-url";
import { isOidcProvider, startOidc } from "@/lib/sso";
import { safeNext } from "@/lib/safe-next";

const SEE_OTHER = 303;
/** The sign-in must finish within ten minutes. */
const FLOW_SECONDS = 600;
const SSO_COOKIE = "wl_sso";

/** Send the person to Google or Microsoft. State and the PKCE verifier wait in a short-lived cookie. */
export async function GET(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const next = safeNext(new URL(req.url).searchParams.get("next"));
  if (!isOidcProvider(provider)) return goTo(req, "/login?sso_error=Unknown+sign-in+option.");
  try {
    const { url, state, verifier } = startOidc(provider);
    const jar = await cookies();
    jar.set(SSO_COOKIE, JSON.stringify({ provider, state, verifier, next }), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/api/sso",
      maxAge: FLOW_SECONDS,
    });
    return NextResponse.redirect(url, SEE_OTHER);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Sign-in failed.";
    return goTo(req, `/login?sso_error=${encodeURIComponent(message)}`);
  }
}
