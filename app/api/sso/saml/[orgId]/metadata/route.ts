import { generateServiceProviderMetadata } from "@node-saml/node-saml";
import { isUuid } from "@/lib/db";
import { spAcsUrl, spEntityId } from "@/lib/sso";

const NOT_FOUND = 404;

/** Whitlock's side of the SAML setup, to paste into Okta, Entra ID or Google Workspace. */
export async function GET(_req: Request, { params }: { params: Promise<{ orgId: string }> }) {
  const { orgId } = await params;
  if (!isUuid(orgId)) return new Response("Not found", { status: NOT_FOUND });
  const xml = generateServiceProviderMetadata({
    issuer: spEntityId(orgId),
    callbackUrl: spAcsUrl(orgId),
    identifierFormat: "urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress",
    wantAssertionsSigned: true,
  });
  return new Response(xml, { headers: { "Content-Type": "application/samlmetadata+xml" } });
}
