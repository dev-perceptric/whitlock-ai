import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getOrgContext } from "@/lib/auth";
import { isConfigured, isProvider, startAuth } from "@/lib/connectors";
import { getFirmSettings } from "@/lib/orgs";

const SEE_OTHER = 303;
/** The sign-in must finish within ten minutes. */
const FLOW_SECONDS = 600;
const OAUTH_COOKIE = "wl_oauth";

function back(req: Request, message: string) {
  return NextResponse.redirect(new URL(`/settings?connector_error=${encodeURIComponent(message)}#connections`, req.url), SEE_OTHER);
}

/** Send the user to Google or Microsoft to sign in. State and the PKCE verifier wait in a short-lived cookie. */
export async function GET(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const ctx = await getOrgContext();
  if (!ctx) return NextResponse.redirect(new URL("/login", req.url), SEE_OTHER);
  if (!isProvider(provider)) return back(req, "Unknown file service.");
  if (!isConfigured(provider)) return back(req, "This connector is not set up on the server yet.");
  if (!(await getFirmSettings(ctx.org.id)).connectors) return back(req, "File connectors are turned off for your firm. An admin can turn them on.");
  const { url, state, verifier } = startAuth(provider);
  const jar = await cookies();
  jar.set(OAUTH_COOKIE, JSON.stringify({ provider, state, verifier, orgId: ctx.org.id, userId: ctx.user.id }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/api/connectors",
    maxAge: FLOW_SECONDS,
  });
  return NextResponse.redirect(url, SEE_OTHER);
}
