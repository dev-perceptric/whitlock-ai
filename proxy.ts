import { NextResponse, type NextRequest } from "next/server";
import { buildCsp, cspHeaderName } from "./lib/csp";
import { otherAddress } from "./lib/site";

const NONCE_BYTES = 16;

/** Send people to the right address, then give each page request a fresh nonce and a Content Security Policy that uses it. */
export function proxy(request: NextRequest) {
  const elsewhere = otherAddress(request.headers.get("host") ?? "", request.nextUrl.pathname, request.nextUrl.search);
  if (elsewhere) return NextResponse.redirect(elsewhere);
  const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(NONCE_BYTES))).toString("base64");
  const policy = buildCsp(nonce, request.nextUrl.pathname, process.env.NODE_ENV === "development");
  // Next.js reads the nonce from this request header and adds it to its own scripts.
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("content-security-policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set(cspHeaderName(), policy);
  return response;
}

export const config = {
  // Pages only: skip API routes, Next.js files and static assets.
  matcher: [
    {
      source: "/((?!api/|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|webp|svg|ico|xml|txt|mp4)$).*)",
      missing: [{ type: "header", key: "next-router-prefetch" }],
    },
  ],
};
