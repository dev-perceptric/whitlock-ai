import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { startSession } from "@/lib/auth";
import { finishOidc, isOidcProvider, resolveIdentity } from "@/lib/sso";
import { safeNext } from "@/lib/safe-next";

const SEE_OTHER = 303;
const SSO_COOKIE = "wl_sso";

type Flow = { provider: string; state: string; verifier: string; next: string };

function readFlow(raw: string | undefined): Flow | null {
  try {
    return raw ? (JSON.parse(raw) as Flow) : null;
  } catch {
    return null;
  }
}

/** Google or Microsoft sends the person back with a code. Check the state, find the account, sign in. */
export async function GET(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const url = new URL(req.url);
  const jar = await cookies();
  const flow = readFlow(jar.get(SSO_COOKIE)?.value);
  jar.delete({ name: SSO_COOKIE, path: "/api/sso" });
  const fail = (message: string) => NextResponse.redirect(new URL(`/login?sso_error=${encodeURIComponent(message)}`, req.url), SEE_OTHER);
  if (url.searchParams.get("error")) return fail(url.searchParams.get("error_description") || "Sign-in was cancelled.");
  const code = url.searchParams.get("code");
  if (!code || !flow || !isOidcProvider(provider) || flow.provider !== provider || flow.state !== url.searchParams.get("state")) {
    return fail("Sign-in could not be checked. Try again.");
  }
  try {
    const identity = await finishOidc(provider, code, flow.verifier);
    const { userId, orgId } = await resolveIdentity(identity);
    await startSession(userId, orgId, { sso: true });
    return NextResponse.redirect(new URL(safeNext(flow.next), req.url), SEE_OTHER);
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Sign-in failed.");
  }
}
