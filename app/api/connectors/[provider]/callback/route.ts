import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getOrgContext } from "@/lib/auth";
import { finishAuth, isProvider } from "@/lib/connectors";
import { inOrg } from "@/lib/usage";

const SEE_OTHER = 303;
const OAUTH_COOKIE = "wl_oauth";

type Flow = { provider: string; state: string; verifier: string; orgId: string; userId: string };

function readFlow(raw: string | undefined): Flow | null {
  try {
    return raw ? (JSON.parse(raw) as Flow) : null;
  } catch {
    return null;
  }
}

function settings(req: Request, query: string) {
  return NextResponse.redirect(new URL(`/settings?${query}#connections`, req.url), SEE_OTHER);
}

/** The provider sends the user back here with a code. Check the state, trade the code, save the connection. */
export async function GET(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const url = new URL(req.url);
  const jar = await cookies();
  const flow = readFlow(jar.get(OAUTH_COOKIE)?.value);
  jar.delete({ name: OAUTH_COOKIE, path: "/api/connectors" });
  const ctx = await getOrgContext();
  if (!ctx) return NextResponse.redirect(new URL("/login", req.url), SEE_OTHER);
  const fail = (message: string) => settings(req, `connector_error=${encodeURIComponent(message)}`);
  if (url.searchParams.get("error")) return fail(url.searchParams.get("error_description") || "Sign-in was cancelled.");
  const code = url.searchParams.get("code");
  const sameFlow = flow && isProvider(provider) && flow.provider === provider && flow.state === url.searchParams.get("state");
  if (!code || !sameFlow || flow.orgId !== ctx.org.id || flow.userId !== ctx.user.id) return fail("Sign-in could not be checked. Try connecting again.");
  try {
    await inOrg(ctx.org.id, () => finishAuth(ctx.org.id, ctx.user.id, provider, code, flow.verifier));
    return settings(req, `connected=${provider}`);
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Sign-in failed.");
  }
}
