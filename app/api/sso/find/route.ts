import { findSso } from "@/lib/sso";
import { checkOrigin, errorResponse, HttpError, json, readJson } from "@/lib/http";
import { safeNext } from "@/lib/safe-next";

const NOT_FOUND = 404;

/** Find the firm's SAML sign-in from a work email. */
export async function POST(req: Request) {
  try {
    checkOrigin(req);
    const body = await readJson(req);
    const found = await findSso(typeof body.email === "string" ? body.email : "");
    if (!found) throw new HttpError(NOT_FOUND, "No firm has set up single sign-on for that email. Sign in with your password, Google or Microsoft.");
    return json({ url: `/api/sso/saml/${found.orgId}/start?next=${encodeURIComponent(safeNext(body.next))}` });
  } catch (err) {
    return errorResponse(err);
  }
}
