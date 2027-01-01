import { NextResponse } from "next/server";

const SEE_OTHER = 303;

const first = (value: string | null) => value?.split(",")[0].trim() ?? "";

/**
 * The app's public address: APP_URL, or in development the address the browser asked for.
 * The address in req.url is no use for links, because behind the proxy it names the server itself (https://0.0.0.0:3000).
 */
export function appUrl(req: Request): string {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const url = new URL(req.url);
  const host = first(req.headers.get("x-forwarded-host")) || first(req.headers.get("host")) || url.host;
  const proto = first(req.headers.get("x-forwarded-proto")) || url.protocol.replace(":", "");
  return `${proto}://${host}`;
}

/** Send the browser to a page of the app. */
export function goTo(req: Request, path: string): NextResponse {
  return NextResponse.redirect(new URL(path, appUrl(req)), SEE_OTHER);
}
