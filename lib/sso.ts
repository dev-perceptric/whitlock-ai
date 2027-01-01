import "server-only";
import { outbound } from "./outbound";
import { queueSeatSync, requireFeature, TRIAL_FULL_JOINING, trialFull } from "./billing";
import crypto from "node:crypto";
import dns from "node:dns";
import { DOMParser } from "@xmldom/xmldom";
import { SAML, ValidateInResponseTo, type Profile } from "@node-saml/node-saml";
import { isUuid, query, withOrg, withTx, type Db } from "./db";
import { audit } from "./audit";
import { BAD_REQUEST, FORBIDDEN, HttpError, notFound } from "./errors";
import { hashToken, normalizeEmail } from "./passwords";
import { googleApi, googleAuthUrl, googleTokenUrl, msGraph, msLogin } from "./connectors";
import { clearUnconfirmed, endAllSessions, unusablePassword } from "./accounts";

// Single sign-on: Google and Microsoft (OpenID Connect), a firm's own SAML provider,
// email domains proved with DNS, and the "require SSO" rule.

export type OidcProvider = "google" | "microsoft";
export const OIDC_PROVIDERS: readonly OidcProvider[] = ["google", "microsoft"];
export const OIDC_LABEL: Record<OidcProvider, string> = { google: "Continue with Google", microsoft: "Continue with Microsoft" };

const VERIFIER_BYTES = 32;
const TOKEN_BYTES = 16;
const ERROR_MAX = 300;
const DAY_MS = 86_400_000;
const SECOND_MS = 1000;
const CLOCK_SKEW_MS = 120_000;
const CERT_LINE = 64;
const DOMAIN_MAX = 253;
const CONFLICT = 409;

/** Webmail domains no firm can claim. */
const PUBLIC_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "msn.com",
  "yahoo.com",
  "icloud.com",
  "me.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
  "gmx.com",
  "mail.com",
  "zoho.com",
  "yandex.com",
]);

export class SsoError extends HttpError {
  constructor(message: string) {
    super(FORBIDDEN, message);
  }
}

// Strips one trailing slash from a URL. Matches the "/" in "https://x.com/"; leaves "https://x.com" alone.
// https://regex101.com/?regex=%5C%2F%24&testString=https%3A%2F%2Fx.com%2F
const appUrl = () => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

export function isOidcProvider(value: unknown): value is OidcProvider {
  return value === "google" || value === "microsoft";
}

const OIDC_CONFIGURED: Record<OidcProvider, () => boolean> = {
  google: () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
  microsoft: () => Boolean(process.env.MS_CLIENT_ID && process.env.MS_CLIENT_SECRET),
};

/** Sign-in buttons to show: those with keys set on the server. */
export function oidcButtons(): { id: OidcProvider; label: string }[] {
  return OIDC_PROVIDERS.filter((p) => OIDC_CONFIGURED[p]()).map((id) => ({ id, label: OIDC_LABEL[id] }));
}

export const oidcRedirectUri = (provider: OidcProvider) => `${appUrl()}/api/sso/${provider}/callback`;

// ---------------------------------------------------------------------------
// OpenID Connect: Google and Microsoft
// ---------------------------------------------------------------------------

/**
 * What a provider tells us about the person. A Google or SAML email is trusted on its own. A Microsoft one is trusted only
 * when the account comes from the tenant (`tenant`) recorded by the firm that holds the email's domain.
 */
export type Identity = { provider: string; subject: string; email: string; emailTrusted: boolean; name: string; tenant?: string };

type OidcDriver = {
  authUrl: (state: string, challenge: string) => string;
  tokenUrl: () => string;
  client: () => { client_id: string; client_secret: string };
  identity: (tokens: { access: string; id: string }) => Promise<Identity>;
};

async function getJson<T>(url: string, token: string): Promise<T> {
  const res = await outbound(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new SsoError(`Sign-in failed: the provider answered ${res.status}.`);
  return res.json() as Promise<T>;
}

type IdClaims = { aud?: string; iss?: string; tid?: string; exp?: number };

function idClaims(idToken: string): IdClaims {
  try {
    return (JSON.parse(Buffer.from(idToken.split(".")[1] ?? "", "base64url").toString("utf8")) ?? {}) as IdClaims;
  } catch {
    return {};
  }
}

/**
 * The tenant in a Microsoft ID token, after checking that it was made for Whitlock, by that tenant, and is still good.
 * The token comes straight from Microsoft's token endpoint over HTTPS in exchange for our client secret, which stands in
 * for a signature check (OpenID Connect Core 3.1.3.7, rule 6). Never use this for a token the browser sent.
 */
function idTokenTenant(idToken: string): string {
  const c = idClaims(idToken);
  const good = isUuid(c.tid) && c.aud === process.env.MS_CLIENT_ID && c.iss === `https://login.microsoftonline.com/${c.tid}/v2.0` && (c.exp ?? 0) * SECOND_MS + CLOCK_SKEW_MS > Date.now();
  if (!good || !c.tid) throw new SsoError("Microsoft's sign-in answer could not be checked. Try again.");
  return c.tid.toLowerCase();
}

const OIDC: Record<OidcProvider, OidcDriver> = {
  google: {
    authUrl: (state, challenge) =>
      `${googleAuthUrl()}?${new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID ?? "",
        redirect_uri: oidcRedirectUri("google"),
        response_type: "code",
        scope: "openid email profile",
        prompt: "select_account",
        state,
        code_challenge: challenge,
        code_challenge_method: "S256",
      })}`,
    tokenUrl: googleTokenUrl,
    client: () => ({ client_id: process.env.GOOGLE_CLIENT_ID ?? "", client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "" }),
    identity: async ({ access }) => {
      const me = await getJson<{ sub?: string; email?: string; email_verified?: boolean; name?: string }>(`${googleApi()}/oauth2/v3/userinfo`, access);
      if (!me.sub || !me.email) throw new SsoError("Google did not share an email address.");
      return { provider: "google", subject: me.sub, email: normalizeEmail(me.email), emailTrusted: me.email_verified === true, name: me.name ?? "" };
    },
  },
  microsoft: {
    authUrl: (state, challenge) =>
      `${msLogin()}/authorize?${new URLSearchParams({
        client_id: process.env.MS_CLIENT_ID ?? "",
        redirect_uri: oidcRedirectUri("microsoft"),
        response_type: "code",
        scope: "openid email profile User.Read",
        prompt: "select_account",
        state,
        code_challenge: challenge,
        code_challenge_method: "S256",
      })}`,
    tokenUrl: () => `${msLogin()}/token`,
    client: () => ({ client_id: process.env.MS_CLIENT_ID ?? "", client_secret: process.env.MS_CLIENT_SECRET ?? "" }),
    // Microsoft lets a tenant's admin set any email on an account, so the tenant is kept with it and checked in resolveIdentity.
    identity: async ({ access, id }) => {
      const tenant = idTokenTenant(id);
      const me = await getJson<{ id?: string; mail?: string | null; userPrincipalName?: string; displayName?: string }>(`${msGraph()}/me`, access);
      const email = me.mail || me.userPrincipalName || "";
      if (!me.id || !email.includes("@")) throw new SsoError("Microsoft did not share an email address.");
      return { provider: "microsoft", subject: me.id, email: normalizeEmail(email), emailTrusted: false, name: me.displayName ?? "", tenant };
    },
  },
};

export function startOidc(provider: OidcProvider): { url: string; state: string; verifier: string } {
  if (!OIDC_CONFIGURED[provider]()) throw new SsoError("This sign-in option is not set up on the server.");
  const state = crypto.randomBytes(TOKEN_BYTES).toString("base64url");
  const verifier = crypto.randomBytes(VERIFIER_BYTES).toString("base64url");
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
  return { url: OIDC[provider].authUrl(state, challenge), state, verifier };
}

export async function finishOidc(provider: OidcProvider, code: string, verifier: string): Promise<Identity> {
  const d = OIDC[provider];
  const res = await outbound(d.tokenUrl(), {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ ...d.client(), code, code_verifier: verifier, grant_type: "authorization_code", redirect_uri: oidcRedirectUri(provider) }),
  });
  const data = (await res.json().catch(() => ({}))) as { access_token?: string; id_token?: string; error_description?: string; error?: string };
  if (!res.ok || !data.access_token) throw new SsoError((data.error_description || data.error || "Sign-in failed. Try again.").slice(0, ERROR_MAX));
  return d.identity({ access: data.access_token, id: data.id_token ?? "" });
}

// ---------------------------------------------------------------------------
// Matching a sign-in to a Whitlock account
// ---------------------------------------------------------------------------

const NOT_A_MEMBER = "You're not a member of this firm yet. Ask an admin to invite you, or to let new people from your email domain join.";

const domainOf = (email: string) => email.split("@")[1] ?? "";

type DomainOwner = { org_id: string; auto_join: boolean; ms_tenant_id: string | null };

/** The firm that holds a verified domain, if any. */
export async function domainOwner(domain: string): Promise<DomainOwner | null> {
  const rows = await query<DomainOwner>(
    "SELECT d.org_id, d.auto_join, o.ms_tenant_id FROM org_domains d JOIN organizations o ON o.id = d.org_id WHERE d.domain = $1 AND d.verified_at IS NOT NULL",
    [domain],
  );
  return rows[0] ?? null;
}

/** Why an account that isn't linked yet can't sign in. */
function strangerMessage(identity: Identity, owner: DomainOwner | null, trusted: boolean, forOrg: string | null): string {
  if (identity.provider === "microsoft" && owner && !trusted) {
    return owner.ms_tenant_id
      ? "This Microsoft account isn't from the Microsoft organization your firm uses. Sign in with your work account, or ask your firm's owner to check the tenant ID in Settings."
      : "Your firm hasn't set up Microsoft sign-in yet. Ask its owner to add the firm's Microsoft tenant ID in Settings, under Single sign-on.";
  }
  if (forOrg) return NOT_A_MEMBER;
  return `There is no Whitlock account for ${identity.email}. Ask your firm for an invite.`;
}

/**
 * Find or create the Whitlock user for a sign-in.
 * 1. A sign-in linked before. 2. An account with that email, when the email can be trusted.
 * 3. A new person from a verified domain whose firm lets people join or invited them.
 * Returns the user and the firm to open, or no firm for someone who was removed from their last one.
 */
export async function resolveIdentity(identity: Identity, forOrg: string | null = null): Promise<{ userId: string; orgId: string | null }> {
  const owner = await domainOwner(domainOf(identity.email));
  const trusted = identity.emailTrusted || (identity.provider === "microsoft" && Boolean(owner?.ms_tenant_id) && owner?.ms_tenant_id === identity.tenant);
  const result = await withTx(async (db) => {
    const linked = await db.query<{ user_id: string }>("SELECT user_id FROM user_identities WHERE provider = $1 AND subject = $2", [identity.provider, identity.subject]);
    const byEmail = trusted ? await db.query<{ id: string }>("SELECT id FROM users WHERE email = $1", [identity.email]) : { rows: [] };
    const known = linked.rows[0]?.user_id ?? byEmail.rows[0]?.id ?? null;
    const mayJoin = trusted ? owner : null;
    const invite = mayJoin
      ? (await db.query<{ role: string }>("SELECT role FROM member_invites WHERE org_id = $1 AND email = $2 AND expires_at > now()", [mayJoin.org_id, identity.email])).rows[0]
      : undefined;
    const joinOrg = mayJoin && (mayJoin.auto_join || invite) ? mayJoin.org_id : null;
    if (!known && !joinOrg) throw new SsoError(strangerMessage(identity, owner, trusted, forOrg));
    const userId =
      known ??
      (
        await db.query<{ id: string }>("INSERT INTO users (email, name, password_hash, email_confirmed_at) VALUES ($1, $2, $3, now()) RETURNING id", [
          identity.email,
          identity.name || identity.email,
          await unusablePassword(),
        ])
      ).rows[0].id;
    await db.query("INSERT INTO user_identities (provider, subject, user_id, email) VALUES ($1, $2, $3, $4) ON CONFLICT (provider, subject) DO NOTHING", [
      identity.provider,
      identity.subject,
      userId,
      identity.email,
    ]);
    const isMember = joinOrg ? (await db.query("SELECT 1 FROM memberships WHERE org_id = $1 AND user_id = $2", [joinOrg, userId])).rows.length > 0 : false;
    const full = joinOrg && !isMember ? await trialFull(db, joinOrg, identity.email, !invite) : false;
    const joining = joinOrg && !isMember && !full;
    if (joining) {
      await clearUnconfirmed(db, userId, identity);
      // The firm trusts this email, so the person is who it says.
      await db.query("UPDATE users SET email_confirmed_at = now() WHERE id = $1 AND email = $2 AND email_confirmed_at IS NULL", [userId, identity.email]);
      await db.query("DELETE FROM member_invites WHERE org_id = $1 AND email = $2", [joinOrg, identity.email]);
    }
    const joined = joining ? await db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING 1", [joinOrg, userId, invite?.role ?? "member"]) : { rows: [] };
    const orgs = await db.query<{ org_id: string }>("SELECT org_id FROM memberships WHERE user_id = $1 ORDER BY (org_id = $2) DESC, created_at", [userId, forOrg ?? joinOrg ?? owner?.org_id ?? null]);
    // Someone with another firm on Whitlock still signs in there.
    if (full && (forOrg || !orgs.rows[0])) throw new SsoError(TRIAL_FULL_JOINING);
    if (forOrg && orgs.rows[0]?.org_id !== forOrg) throw new SsoError(NOT_A_MEMBER);
    return { userId, orgId: orgs.rows[0]?.org_id ?? null, joined: joined.rows.length > 0 };
  });
  const { userId, orgId, joined } = result;
  if (orgId) {
    if (joined) await withOrg(orgId, (db) => audit(db, orgId, userId, "member.joined", identity.email, { via: identity.provider }));
    if (joined) await queueSeatSync(orgId);
    await withOrg(orgId, (db) => audit(db, orgId, userId, "user.signed_in", identity.provider));
  }
  return { userId, orgId };
}

// ---------------------------------------------------------------------------
// Email domains
// ---------------------------------------------------------------------------

export type DomainRow = { id: string; domain: string; token: string; verified_at: Date | null; auto_join: boolean };

// A plain domain name. Matches "smith-law.co.uk"; rejects "smith law.com" and "-x.com".
// https://regex101.com/?regex=%5E(%3F%3D.%7B1%2C253%7D%24)(%5Ba-z0-9%5D(%5Ba-z0-9-%5D*%5Ba-z0-9%5D)%3F%5C.)%2B%5Ba-z%5D%7B2%2C%7D%24&testString=smith-law.co.uk
const DOMAIN_RE = /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/;

export function checkDomain(value: unknown): string {
  const d = String(value ?? "")
    .trim()
    .toLowerCase()
    .replace("@", "");
  if (!d || d.length > DOMAIN_MAX || !DOMAIN_RE.test(d)) throw new HttpError(BAD_REQUEST, "Enter a domain like smithlaw.com.");
  if (PUBLIC_DOMAINS.has(d)) throw new HttpError(BAD_REQUEST, `${d} is a public email service. Claim your firm's own domain.`);
  return d;
}

export async function listDomains(orgId: string): Promise<DomainRow[]> {
  return query<DomainRow>("SELECT id, domain, token, verified_at, auto_join FROM org_domains WHERE org_id = $1 ORDER BY domain", [orgId]);
}

export async function addDomain(orgId: string, userId: string, value: unknown): Promise<DomainRow> {
  const domain = checkDomain(value);
  if (await domainOwner(domain)) throw new HttpError(CONFLICT, "Another firm has already verified this domain.");
  const token = `whitlock-verify=${crypto.randomBytes(TOKEN_BYTES).toString("hex")}`;
  const rows = await query<DomainRow>(
    `INSERT INTO org_domains (org_id, domain, token) VALUES ($1, $2, $3)
     ON CONFLICT (org_id, domain) DO UPDATE SET domain = EXCLUDED.domain
     RETURNING id, domain, token, verified_at, auto_join`,
    [orgId, domain, token],
  );
  await withOrg(orgId, (db) => audit(db, orgId, userId, "sso.domain_added", domain));
  return rows[0];
}

/** TXT records for a name. DNS_SERVERS (comma list of host:port) points at a test server. */
async function txtRecords(name: string): Promise<string[]> {
  const resolver = new dns.promises.Resolver();
  const servers = (process.env.DNS_SERVERS ?? "").split(",").filter(Boolean);
  if (servers.length) resolver.setServers(servers);
  try {
    return (await resolver.resolveTxt(name)).map((parts) => parts.join(""));
  } catch {
    return [];
  }
}

export async function verifyDomain(orgId: string, userId: string, id: string): Promise<DomainRow> {
  const rows = await query<DomainRow>("SELECT id, domain, token, verified_at, auto_join FROM org_domains WHERE id = $1 AND org_id = $2", [id, orgId]);
  const d = rows[0];
  if (!d) throw notFound("Domain");
  if (d.verified_at) return d;
  const found = await txtRecords(d.domain);
  if (!found.includes(d.token)) throw new HttpError(BAD_REQUEST, `No TXT record with ${d.token} was found on ${d.domain} yet. DNS changes can take a few minutes.`);
  if (await domainOwner(d.domain)) throw new HttpError(CONFLICT, "Another firm has already verified this domain.");
  const done = await query<DomainRow>("UPDATE org_domains SET verified_at = now() WHERE id = $1 RETURNING id, domain, token, verified_at, auto_join", [id]);
  await withOrg(orgId, (db) => audit(db, orgId, userId, "sso.domain_verified", d.domain));
  return done[0];
}

export async function setAutoJoin(orgId: string, userId: string, id: string, on: boolean): Promise<void> {
  const rows = await query<{ domain: string }>("UPDATE org_domains SET auto_join = $3 WHERE id = $1 AND org_id = $2 AND verified_at IS NOT NULL RETURNING domain", [id, orgId, on]);
  if (!rows[0]) throw new HttpError(BAD_REQUEST, "Verify the domain first.");
  await withOrg(orgId, (db) => audit(db, orgId, userId, "sso.domain_auto_join", rows[0].domain, { on }));
}

const hasDomain = async (db: Db, orgId: string) => (await db.query("SELECT 1 FROM org_domains WHERE org_id = $1 AND verified_at IS NOT NULL", [orgId])).rows.length > 0;

export async function removeDomain(orgId: string, userId: string, id: string): Promise<void> {
  const rows = await withTx(async (db) => {
    // Locked, as in setRequireSso, so a change made at the same moment can't leave a firm that requires SSO with no domain.
    const org = await db.query<{ require_sso: boolean }>("SELECT require_sso FROM organizations WHERE id = $1 FOR UPDATE", [orgId]);
    const gone = await db.query<{ domain: string; verified_at: Date | null }>("DELETE FROM org_domains WHERE id = $1 AND org_id = $2 RETURNING domain, verified_at", [id, orgId]);
    if (org.rows[0]?.require_sso && gone.rows[0]?.verified_at && !(await hasDomain(db, orgId))) {
      throw new HttpError(BAD_REQUEST, "Your firm requires single sign-on, and that needs a verified domain. Verify another domain first, or ask the owner to turn the rule off.");
    }
    return gone.rows;
  });
  if (!rows[0]) throw notFound("Domain");
  await withOrg(orgId, (db) => audit(db, orgId, userId, "sso.domain_removed", rows[0].domain));
}

// ---------------------------------------------------------------------------
// SAML
// ---------------------------------------------------------------------------

export type SamlConfig = { idp_entity_id: string; sso_url: string; certificate: string; enabled: boolean };

export const spEntityId = (orgId: string) => `${appUrl()}/api/sso/saml/${orgId}/metadata`;
export const spAcsUrl = (orgId: string) => `${appUrl()}/api/sso/saml/${orgId}/acs`;

export async function getSamlConfig(orgId: string): Promise<SamlConfig | null> {
  const rows = await query<SamlConfig>("SELECT idp_entity_id, sso_url, certificate, enabled FROM saml_configs WHERE org_id = $1", [orgId]);
  return rows[0] ?? null;
}

const firstText = (doc: Document, tag: string) => doc.getElementsByTagNameNS("*", tag).item(0)?.textContent?.trim() ?? "";

/** Pull the sign-in URL, entity id and signing certificate out of IdP metadata XML. */
export function parseIdpMetadata(xml: string): { entityId: string; ssoUrl: string; certificate: string } {
  const doc = new DOMParser().parseFromString(xml, "text/xml") as unknown as Document;
  const entity = doc.getElementsByTagNameNS("*", "EntityDescriptor").item(0);
  const services = Array.from({ length: doc.getElementsByTagNameNS("*", "SingleSignOnService").length }, (_, i) => doc.getElementsByTagNameNS("*", "SingleSignOnService").item(i));
  const redirect = services.find((s) => s?.getAttribute("Binding")?.endsWith("HTTP-Redirect")) ?? services[0];
  const result = { entityId: entity?.getAttribute("entityID") ?? "", ssoUrl: redirect?.getAttribute("Location") ?? "", certificate: firstText(doc, "X509Certificate") };
  if (!result.ssoUrl || !result.certificate) throw new HttpError(BAD_REQUEST, "The metadata has no sign-in URL or signing certificate.");
  return result;
}

/** Store a certificate as PEM body text without headers or spaces. */
function cleanCert(cert: string): string {
  const body = cert.replace("-----BEGIN CERTIFICATE-----", "").replace("-----END CERTIFICATE-----", "").split("").filter((c) => c.trim()).join("");
  if (!body) throw new HttpError(BAD_REQUEST, "Paste the signing certificate.");
  const lines = Array.from({ length: Math.ceil(body.length / CERT_LINE) }, (_, i) => body.slice(i * CERT_LINE, (i + 1) * CERT_LINE));
  const pem = `-----BEGIN CERTIFICATE-----\n${lines.join("\n")}\n-----END CERTIFICATE-----`;
  try {
    new crypto.X509Certificate(pem);
  } catch {
    throw new HttpError(BAD_REQUEST, "That certificate could not be read.");
  }
  return body;
}

export async function saveSamlConfig(orgId: string, userId: string, input: { metadata?: unknown; ssoUrl?: unknown; certificate?: unknown; entityId?: unknown; enabled?: unknown }): Promise<SamlConfig> {
  await requireFeature(orgId, "saml", "SAML single sign-on");
  const fromXml = typeof input.metadata === "string" && input.metadata.trim() ? parseIdpMetadata(input.metadata) : null;
  const ssoUrl = fromXml?.ssoUrl ?? String(input.ssoUrl ?? "").trim();
  if (!ssoUrl.startsWith("https://") && !ssoUrl.startsWith("http://localhost")) throw new HttpError(BAD_REQUEST, "The sign-in URL must start with https://.");
  const certificate = cleanCert(fromXml?.certificate ?? String(input.certificate ?? ""));
  const entityId = fromXml?.entityId ?? String(input.entityId ?? "").trim();
  const enabled = input.enabled !== false;
  const rows = await query<SamlConfig>(
    `INSERT INTO saml_configs (org_id, idp_entity_id, sso_url, certificate, enabled) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (org_id) DO UPDATE SET idp_entity_id = EXCLUDED.idp_entity_id, sso_url = EXCLUDED.sso_url,
       certificate = EXCLUDED.certificate, enabled = EXCLUDED.enabled, updated_at = now()
     RETURNING idp_entity_id, sso_url, certificate, enabled`,
    [orgId, entityId, ssoUrl, certificate, enabled],
  );
  await withOrg(orgId, (db) => audit(db, orgId, userId, "sso.saml_saved", entityId || ssoUrl, { enabled }));
  return rows[0];
}

export async function removeSamlConfig(orgId: string, userId: string): Promise<void> {
  await query("DELETE FROM saml_configs WHERE org_id = $1", [orgId]);
  await query("UPDATE organizations SET require_sso = false WHERE id = $1", [orgId]);
  await withOrg(orgId, (db) => audit(db, orgId, userId, "sso.saml_removed"));
}

function samlFor(orgId: string, config: SamlConfig): SAML {
  return new SAML({
    callbackUrl: spAcsUrl(orgId),
    entryPoint: config.sso_url,
    issuer: spEntityId(orgId),
    idpCert: config.certificate,
    idpIssuer: config.idp_entity_id || undefined,
    audience: spEntityId(orgId),
    wantAssertionsSigned: true,
    wantAuthnResponseSigned: false,
    validateInResponseTo: ValidateInResponseTo.never,
    acceptedClockSkewMs: CLOCK_SKEW_MS,
    disableRequestedAuthnContext: true,
    identifierFormat: "urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress",
  });
}

async function enabledConfig(orgId: string): Promise<SamlConfig> {
  const config = await getSamlConfig(orgId);
  if (!config?.enabled) throw new SsoError("This firm has not set up SAML sign-in.");
  return config;
}

export async function samlStartUrl(orgId: string, relayState: string): Promise<string> {
  const config = await enabledConfig(orgId);
  return samlFor(orgId, config).getAuthorizeUrlAsync(relayState, undefined, {});
}

const EMAIL_ATTRS = ["email", "mail", "urn:oid:0.9.2342.19200300.100.1.3", "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress", "nameID"];
const NAME_ATTRS = ["displayName", "http://schemas.microsoft.com/identity/claims/displayname", "name", "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name"];

const attr = (profile: Profile, keys: string[]) => keys.map((k) => profile[k]).find((v): v is string => typeof v === "string" && v.length > 0) ?? "";

/**
 * Check a SAML response for a firm: signed by its provider, for this app, in time, used once,
 * and for an email on one of the firm's verified domains.
 */
export async function finishSaml(orgId: string, samlResponse: string): Promise<{ userId: string; orgId: string | null }> {
  const config = await enabledConfig(orgId);
  const checked = await samlFor(orgId, config)
    .validatePostResponseAsync({ SAMLResponse: samlResponse })
    .catch((err: Error) => {
      throw new SsoError(`The sign-in response was refused: ${err.message}`.slice(0, ERROR_MAX));
    });
  const profile = checked.profile;
  if (!profile) throw new SsoError("The sign-in response had no user.");
  const assertionXml = profile.getAssertionXml?.() ?? "";
  const replayId = crypto.createHash("sha256").update(`${orgId}:${assertionXml}`).digest("hex");
  await query("DELETE FROM saml_replays WHERE expires_at < now()");
  const fresh = await query("INSERT INTO saml_replays (id, expires_at) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING 1", [replayId, new Date(Date.now() + DAY_MS)]);
  if (!fresh.length) throw new SsoError("This sign-in response was already used.");
  const email = normalizeEmail(attr(profile, EMAIL_ATTRS));
  const owner = await domainOwner(domainOf(email));
  if (owner?.org_id !== orgId) throw new SsoError(`${email || "This account"} is not on one of the firm's verified domains.`);
  return resolveIdentity({ provider: `saml:${orgId}`, subject: profile.nameID || email, email, emailTrusted: true, name: attr(profile, NAME_ATTRS) }, orgId);
}

/** Where to send someone who types their work email on the SSO page. */
export async function findSso(emailOrDomain: string): Promise<{ orgId: string } | null> {
  const domain = emailOrDomain.includes("@") ? domainOf(normalizeEmail(emailOrDomain)) : emailOrDomain.trim().toLowerCase();
  const owner = await domainOwner(domain);
  if (!owner) return null;
  const config = await getSamlConfig(owner.org_id);
  return config?.enabled ? { orgId: owner.org_id } : null;
}

// ---------------------------------------------------------------------------
// Require SSO, and the SCIM token
// ---------------------------------------------------------------------------

export type SsoSettings = { require_sso: boolean; break_glass_user: string | null; scim_on: boolean; ms_tenant_id: string | null };

export async function ssoSettings(orgId: string): Promise<SsoSettings> {
  const rows = await query<SsoSettings>("SELECT require_sso, break_glass_user, ms_tenant_id, scim_token_hash IS NOT NULL AS scim_on FROM organizations WHERE id = $1", [orgId]);
  return rows[0];
}

/**
 * Turn "require SSO" on or off. Needs a verified domain, SSO that works for the person
 * changing it, and one owner who can still use a password if the provider is down.
 */
export async function setRequireSso(orgId: string, userId: string, sessionSso: boolean, on: boolean, breakGlass: unknown): Promise<SsoSettings> {
  if (on) {
    await requireFeature(orgId, "require_sso", "Requiring SSO");
    if (!sessionSso) throw new HttpError(BAD_REQUEST, "Sign in with SSO yourself first, so you know it works.");
    const owner = isUuid(breakGlass) ? await query("SELECT 1 FROM memberships WHERE org_id = $1 AND user_id = $2 AND role = 'owner'", [orgId, breakGlass]) : [];
    if (!owner.length) throw new HttpError(BAD_REQUEST, "Choose an owner as the break-glass account.");
  }
  const glass = on ? String(breakGlass) : null;
  await withTx(async (db) => {
    await db.query("SELECT 1 FROM organizations WHERE id = $1 FOR UPDATE", [orgId]);
    if (on && !(await hasDomain(db, orgId))) throw new HttpError(BAD_REQUEST, "Verify an email domain first.");
    await db.query("UPDATE organizations SET require_sso = $2, break_glass_user = $3 WHERE id = $1", [orgId, on, glass]);
  });
  if (on) await query("DELETE FROM sessions WHERE active_org = $1 AND NOT sso AND user_id IS DISTINCT FROM $2", [orgId, glass]);
  await withOrg(orgId, (db) => audit(db, orgId, userId, "sso.require_changed", on ? "SSO required" : "SSO optional", { breakGlass: glass }));
  return ssoSettings(orgId);
}

/** The tenant every personal Microsoft account (outlook.com and so on) belongs to. */
const PERSONAL_ACCOUNTS = "9188040d-6c67-4c5b-b112-36a304b66dad";

/** Record the firm's Microsoft tenant, or take it out. Microsoft sign-ins already linked to an account keep working. */
export async function setMsTenant(orgId: string, userId: string, value: unknown): Promise<string | null> {
  const id = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (id && !isUuid(id)) throw new HttpError(BAD_REQUEST, "Enter the tenant ID, like 72f988bf-86f1-41af-91ab-2d7cd011db47. It's on the Overview page of the Microsoft Entra admin center.");
  if (id === PERSONAL_ACCOUNTS) throw new HttpError(BAD_REQUEST, "That ID is for personal Microsoft accounts. Use your firm's own tenant ID.");
  await query("UPDATE organizations SET ms_tenant_id = $2 WHERE id = $1", [orgId, id || null]);
  await withOrg(orgId, (db) => audit(db, orgId, userId, "sso.microsoft_tenant", id || "removed"));
  return id || null;
}

/** Make a new SCIM token. Shown once; only its hash is kept. */
export async function newScimToken(orgId: string, userId: string): Promise<string> {
  await requireFeature(orgId, "scim", "SCIM user sync");
  const token = `scim_${crypto.randomBytes(VERIFIER_BYTES).toString("base64url")}`;
  await query("UPDATE organizations SET scim_token_hash = $2 WHERE id = $1", [orgId, hashToken(token)]);
  await withOrg(orgId, (db) => audit(db, orgId, userId, "sso.scim_token_created"));
  return token;
}

export async function revokeScimToken(orgId: string, userId: string): Promise<void> {
  await query("UPDATE organizations SET scim_token_hash = NULL WHERE id = $1", [orgId]);
  await withOrg(orgId, (db) => audit(db, orgId, userId, "sso.scim_token_revoked"));
}

/** Password sign-in is refused when the person's firm requires SSO, unless they are its break-glass owner. */
export async function passwordBlocked(userId: string, orgId: string): Promise<boolean> {
  const rows = await query("SELECT 1 FROM organizations WHERE id = $1 AND require_sso AND break_glass_user IS DISTINCT FROM $2", [orgId, userId]);
  return rows.length > 0;
}

export { endAllSessions };
