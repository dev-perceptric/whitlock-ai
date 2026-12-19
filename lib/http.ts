import "server-only";
import { NextResponse } from "next/server";
import { getOrgContext, isAdmin, type OrgContext } from "./auth";
import { inOrg } from "./usage";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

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
  opts: { admin?: boolean } = {},
) {
  return async (req: Request, routeCtx: { params: Promise<P> }) => {
    try {
      checkOrigin(req);
      const ctx = await getOrgContext();
      if (!ctx) throw new HttpError(401, "Please sign in.");
      if (opts.admin && !isAdmin(ctx.role)) throw new HttpError(403, "Only firm admins can do this.");
      const params = await routeCtx.params;
      return await inOrg(ctx.org.id, () => handler(req, ctx, params));
    } catch (err) {
      return errorResponse(err);
    }
  };
}

export function errorResponse(err: unknown) {
  if (err instanceof HttpError) return json({ error: err.message }, err.status);
  console.error(err);
  return json({ error: "Something went wrong. Please try again." }, 500);
}

export async function readJson<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, "Request body must be JSON.");
  }
}

export function str(value: unknown, field: string, max = 500, required = true): string {
  const s = typeof value === "string" ? value.trim() : "";
  if (required && !s) throw new HttpError(400, `${field} is required.`);
  if (s.length > max) throw new HttpError(400, `${field} is too long (max ${max} characters).`);
  return s;
}

export const NOT_FOUND = 404;
export const FORBIDDEN = 403;
export const BAD_REQUEST = 400;
export const UNPROCESSABLE = 422;

/** A 404 for something missing or out of reach. We never say which, so ids cannot be probed. */
export function notFound(what: string): HttpError {
  return new HttpError(NOT_FOUND, `${what} not found.`);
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
