import "server-only";
import { NextResponse } from "next/server";
import { getOrgContext, isAdmin, type OrgContext } from "./auth";
import { inOrg, inScope, scopeOfPath } from "./usage";
import { BAD_TEXT, HttpError, isBadTextError, isHoldError, LOCKED } from "./errors";
import { assertWritable } from "./billing";
import { assertSwitchOn } from "./orgs";
import { assertCostlyLimit, RateLimitError } from "./costly";
import { reportError } from "./error-report";
import { AiError } from "./ai";
import { parseJson } from "./parse-json";

const BAD_GATEWAY = 502;
const SERVER_ERROR = 500;

export { BAD_REQUEST, FORBIDDEN, HttpError, NOT_FOUND, notFound, str, UNPROCESSABLE } from "./errors";

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

/**
 * Block cross-site form posts: a write request must come from this site.
 * Browsers send Origin on POST/PUT/PATCH/DELETE.
 */
export function checkOrigin(req: Request) {
  if (req.method === "GET" || req.method === "HEAD") return;
  const origin = req.headers.get("origin");
  if (!origin) throw new HttpError(403, "Missing Origin header.");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new HttpError(403, "Bad Origin header.");
  }
  if (!host || originHost !== host) throw new HttpError(403, "Cross-site request blocked.");
}

type Handler<P> = (req: Request, ctx: OrgContext, params: P) => Promise<Response>;

/** Wrap an API route: checks origin, sign-in, active firm, and optional admin role. */
export function route<P = Record<string, string>>(
  handler: Handler<P>,
  /** always: works even when billing has made the firm read-only (billing, account, downloads). */
  opts: { admin?: boolean; owner?: boolean; allowMfaSetup?: boolean; always?: boolean } = {},
) {
  return async (req: Request, routeCtx: { params: Promise<P> }) => {
    try {
      checkOrigin(req);
      const ctx = await getOrgContext();
      if (!ctx) throw new HttpError(401, "Please sign in.");
      if (ctx.mfaSetupNeeded && !opts.allowMfaSetup) throw new HttpError(403, "Your firm requires two-step sign-in. Set it up in Account first.");
      if (opts.admin && !isAdmin(ctx.role)) throw new HttpError(403, "Only firm admins can do this.");
      if (opts.owner && ctx.role !== "owner") throw new HttpError(403, "Only the firm's owner can do this.");
      if (req.method !== "GET" && !opts.always) await assertWritable(ctx.org.id);
      await assertSwitchOn(ctx.org.id, req);
      assertCostlyLimit(req, ctx.org.id, ctx.user.id);
      const params = await routeCtx.params;
      return await inOrg(ctx.org.id, () => inScope(scopeOfPath(new URL(req.url).pathname), () => handler(req, ctx, params)), ctx.user.id);
    } catch (err) {
      return errorResponse(err, req);
    }
  };
}

export function errorResponse(err: unknown, req?: Request) {
  if (err instanceof RateLimitError) {
    const res = json({ error: err.message }, err.status);
    res.headers.set("Retry-After", String(err.retryAfter));
    return res;
  }
  if (err instanceof HttpError) return json({ error: err.message }, err.status);
  if (isBadTextError(err)) return json({ error: BAD_TEXT }, 400);
  if (isHoldError(err)) return json({ error: err.message }, LOCKED);
  if (err instanceof AiError) return json({ error: err.message }, BAD_GATEWAY);
  console.error(err);
  void reportError(err, { route: req ? new URL(req.url).pathname : undefined, method: req?.method, status: SERVER_ERROR });
  return json({ error: "Something went wrong. Please try again." }, SERVER_ERROR);
}

export async function readJson<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    const body: unknown = parseJson(await req.text());
    if (body !== null && typeof body === "object") return body as T;
  } catch {
    // Said below.
  }
  throw new HttpError(400, "Request body must be JSON.");
}

/** Send a file as a download. */
export function fileResponse(data: Uint8Array | Buffer, filename: string, mime: string): Response {
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": mime,
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
