import "server-only";
import crypto from "node:crypto";
import { isUuid, query, withOrg, type Db } from "./db";
import { visibleVaultSql } from "./access";
import { audit } from "./audit";
import { BAD_GATEWAY, BAD_REQUEST, FORBIDDEN, HttpError, notFound } from "./errors";
import { notify } from "./notifications";
import { requireSwitch } from "./orgs";

// Apps connected through Nango. Nango runs the sign-in pop-up, keeps the tokens fresh and passes
// Whitlock's API calls through (its proxy). Whitlock keeps only Nango's connection id, per person.
// Works with Nango Cloud (NANGO_URL unset) or a self-hosted Nango (NANGO_URL set). Signed messages
// (webhooks) need NANGO_WEBHOOK_KEY; without them the connection is checked when the pop-up closes.

export type AppKind = "files" | "search";
export type NangoApp = { key: string; label: string; kind: AppKind; about: string };

export const NANGO_APPS: readonly NangoApp[] = [
  { key: "box", label: "Box", kind: "files", about: "Import files into a Vault and bring in new versions every hour." },
  { key: "dropbox", label: "Dropbox", kind: "files", about: "Import files into a Vault and bring in new versions every hour." },
  { key: "one-drive-personal", label: "OneDrive (personal)", kind: "files", about: "Import files from a personal OneDrive and keep them in sync." },
  { key: "notion", label: "Notion", kind: "search", about: "Threads can search your Notion pages." },
  { key: "confluence", label: "Confluence", kind: "search", about: "Threads can search your Confluence pages." },
  { key: "slack", label: "Slack", kind: "search", about: "Threads can search your Slack messages." },
];
export const APP_KEYS = NANGO_APPS.map((a) => a.key);
export const appOf = (key: string) => NANGO_APPS.find((a) => a.key === key) ?? null;

const CLOUD_URL = "https://api.nango.dev";
const TIMEOUT_MS = 30_000;
const ERROR_MAX = 300;

// Strips one trailing slash. Matches the "/" in "https://n.example.com/"; leaves "https://n.example.com" alone.
// https://regex101.com/?regex=%5C%2F%24&testString=https%3A%2F%2Fn.example.com%2F
export const nangoUrl = () => (process.env.NANGO_URL || CLOUD_URL).replace(/\/$/, "");
export const nangoOn = () => Boolean(process.env.NANGO_SECRET_KEY);
export const webhooksOn = () => Boolean(process.env.NANGO_WEBHOOK_KEY);

/** Nango answered with an error. Shown to the person as a 502. */
export class NangoError extends HttpError {
  constructor(message: string) {
    super(BAD_GATEWAY, message);
  }
}

async function nango<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!nangoOn()) throw new HttpError(BAD_REQUEST, "Connected apps are not set up on this server.");
  const res = await fetch(`${nangoUrl()}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${process.env.NANGO_SECRET_KEY}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const text = await res.text();
  if (!res.ok) throw new NangoError(`Nango answered ${res.status}: ${text.slice(0, ERROR_MAX) || res.statusText}`);
  return (text ? JSON.parse(text) : {}) as T;
}

/** For the health check: Nango answers. Null when Nango is not set up. */
export async function nangoUp(): Promise<boolean | null> {
  if (!nangoOn()) return null;
  try {
    await nango("/connections?limit=1");
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Which apps a firm allows
// ---------------------------------------------------------------------------

export async function allowedApps(orgId: string): Promise<string[]> {
  const r = await query<{ nango_apps: string[] }>("SELECT nango_apps FROM organizations WHERE id = $1", [orgId]);
  return (r[0]?.nango_apps ?? []).filter((a) => APP_KEYS.includes(a));
}

export async function setAllowedApps(orgId: string, userId: string, apps: unknown): Promise<string[]> {
  const list = Array.isArray(apps) ? APP_KEYS.filter((k) => apps.includes(k)) : [];
  await query("UPDATE organizations SET nango_apps = $2 WHERE id = $1", [orgId, list]);
  await withOrg(orgId, (db) => audit(db, orgId, userId, "apps.allowed", list.map((k) => appOf(k)?.label).join(", ") || "none", { apps: list }));
  return list;
}

/** The app, when the firm allows it. File apps also need the firm's file connectors switch. Checked each time an app is used, so turning one off works at once. */
export async function requireAllowed(orgId: string, app: string): Promise<NangoApp> {
  const a = appOf(app);
  if (!a) throw notFound("App");
  if (!(await allowedApps(orgId)).includes(app)) throw new HttpError(FORBIDDEN, `Your firm has not turned on ${a.label}.`);
  if (a.kind === "files") await requireSwitch(orgId, "connectors");
  return a;
}

// ---------------------------------------------------------------------------
// Connect, check, reconnect and remove
// ---------------------------------------------------------------------------

export type NangoConnection = { id: string; user_id: string; app: string; nango_id: string; status: "active" | "error"; last_error: string | null; last_sync_at: Date | null; files: number };

type Session = { data: { token: string; expires_at: string; connect_link?: string } };

const tagsFor = (orgId: string, user: { id: string; email: string }) => ({ organization_id: orgId, end_user_id: user.id, end_user_email: user.email });

/** A short-lived Nango sign-in session for one app, tagged with the person and the firm. */
export async function connectSession(orgId: string, user: { id: string; email: string }, app: string): Promise<{ token: string; link: string }> {
  await requireAllowed(orgId, app);
  const s = await nango<Session>("/connect/sessions", { method: "POST", body: JSON.stringify({ tags: tagsFor(orgId, user), allowed_integrations: [app] }) });
  return { token: s.data.token, link: connectLink(s.data) };
}

/** Where the pop-up goes: Nango's own link, or the self-hosted Connect UI (NANGO_CONNECT_URL) with the token. */
function connectLink(d: Session["data"]): string {
  if (d.connect_link) return d.connect_link;
  const ui = process.env.NANGO_CONNECT_URL;
  return ui ? `${ui}?${new URLSearchParams({ session_token: d.token })}` : "";
}

/** A session to sign in again to a connection whose sign-in broke. It keeps its id. */
export async function reconnectSession(orgId: string, user: { id: string; email: string }, id: string): Promise<{ token: string; link: string }> {
  const conn = await withOrg(orgId, (db) => requireNango(db, user.id, id));
  await requireAllowed(orgId, conn.app);
  const s = await nango<Session>("/connect/sessions/reconnect", {
    method: "POST",
    body: JSON.stringify({ connection_id: conn.nango_id, integration_id: conn.app, tags: tagsFor(orgId, user) }),
  });
  return { token: s.data.token, link: connectLink(s.data) };
}

type RemoteConnection = { connection_id: string; provider_config_key: string; tags?: Record<string, string>; errors?: { type: string }[] };

/** Save a connection that Nango says belongs to this person and firm. */
async function saveConnection(db: Db, orgId: string, userId: string, c: RemoteConnection, allowed: string[]): Promise<string | null> {
  if (!allowed.includes(c.provider_config_key)) return null;
  const broken = (c.errors ?? []).some((e) => e.type === "auth");
  const r = await db.query<{ id: string; fresh: boolean }>(
    `INSERT INTO nango_connections (org_id, user_id, app, nango_id, status, last_error) VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (org_id, user_id, app) DO UPDATE SET nango_id = EXCLUDED.nango_id, status = EXCLUDED.status, last_error = EXCLUDED.last_error
     RETURNING id, (xmax = 0) AS fresh`,
    [orgId, userId, c.provider_config_key, c.connection_id, broken ? "error" : "active", broken ? "Sign-in broke. Reconnect." : null],
  );
  // Files this person brought in from the app before they removed it start syncing again.
  await db.query(
    `UPDATE documents d SET source_nango_id = $1 FROM vaults v
      WHERE v.id = d.vault_id AND d.source_nango_id IS NULL AND d.source_provider = $2 AND d.source_account = $3::text AND ${visibleVaultSql("v", "$3::uuid")}`,
    [r.rows[0].id, c.provider_config_key, userId],
  );
  if (r.rows[0].fresh) await audit(db, orgId, userId, "app.connected", appOf(c.provider_config_key)?.label ?? c.provider_config_key, { connectionId: r.rows[0].id });
  return r.rows[0].id;
}

/** After the pop-up closes: ask Nango for this person's connections in this firm and save them. */
export async function checkConnections(orgId: string, userId: string): Promise<number> {
  const params = new URLSearchParams({ "tags[organization_id]": orgId, "tags[end_user_id]": userId });
  const r = await nango<{ connections: RemoteConnection[] }>(`/connections?${params}`);
  const allowed = await allowedApps(orgId);
  // Only trust a connection whose tags match exactly, in case a filter is ignored.
  const mine = r.connections.filter((c) => c.tags?.organization_id === orgId && c.tags?.end_user_id === userId);
  const saved = await withOrg(orgId, async (db) => Promise.all(mine.map((c) => saveConnection(db, orgId, userId, c, allowed))));
  return saved.filter(Boolean).length;
}

export async function listNango(db: Db, userId: string): Promise<NangoConnection[]> {
  const r = await db.query<NangoConnection>(
    `SELECT c.id, c.user_id, c.app, c.nango_id, c.status, c.last_error, c.last_sync_at,
            (SELECT count(*)::int FROM documents d WHERE d.source_nango_id = c.id) AS files
       FROM nango_connections c WHERE c.user_id = $1 ORDER BY c.app`,
    [userId],
  );
  return r.rows;
}

/** The person's own connection. Anyone else's is a 404. */
export async function requireNango(db: Db, userId: string, id: string): Promise<NangoConnection> {
  const r = isUuid(id)
    ? await db.query<NangoConnection>("SELECT id, user_id, app, nango_id, status, last_error, last_sync_at, 0 AS files FROM nango_connections WHERE id = $1 AND user_id = $2", [id, userId])
    : null;
  if (!r?.rows[0]) throw notFound("Connection");
  return r.rows[0];
}

async function deleteRemote(nangoId: string, app: string): Promise<void> {
  if (!nangoOn()) return;
  try {
    await nango(`/connections/${encodeURIComponent(nangoId)}?${new URLSearchParams({ provider_config_key: app })}`, { method: "DELETE" });
  } catch (err) {
    // Already gone at Nango is fine.
    if (!(err instanceof NangoError) || !err.message.includes("404")) throw err;
  }
}

/** Remove a connection here and at Nango. Imported files stay, but stop syncing. */
export async function removeNango(orgId: string, userId: string, id: string): Promise<void> {
  const conn = await withOrg(orgId, (db) => requireNango(db, userId, id));
  await deleteRemote(conn.nango_id, conn.app);
  await withOrg(orgId, async (db) => {
    await db.query("DELETE FROM nango_connections WHERE id = $1", [conn.id]);
    await audit(db, orgId, userId, "app.removed", appOf(conn.app)?.label ?? conn.app, { connectionId: conn.id });
  });
}

/** A member leaves or the firm closes: their connections are deleted at Nango too. Pass no user for the whole firm. */
export async function forgetNango(orgId: string, userId: string | null): Promise<number> {
  const conns = await withOrg(orgId, async (db) =>
    (await db.query<{ id: string; nango_id: string; app: string }>("SELECT id, nango_id, app FROM nango_connections WHERE $1::uuid IS NULL OR user_id = $1::uuid", [userId])).rows,
  );
  await conns.reduce(async (prev, c) => {
    await prev;
    try {
      await deleteRemote(c.nango_id, c.app);
    } catch (err) {
      console.error(`Nango: could not delete connection ${c.id}`, err);
    }
  }, Promise.resolve());
  await withOrg(orgId, (db) => db.query("DELETE FROM nango_connections WHERE id = ANY($1::uuid[])", [conns.map((c) => c.id)]));
  return conns.length;
}

// ---------------------------------------------------------------------------
// Signed messages (webhooks)
// ---------------------------------------------------------------------------

/** The signature Nango sends: HMAC-SHA256 of the raw body with the signing key, as hex. */
export function signBody(body: string, key: string): string {
  return crypto.createHmac("sha256", key).update(body).digest("hex");
}

export function validSignature(body: string, signature: string | null): boolean {
  const key = process.env.NANGO_WEBHOOK_KEY;
  if (!key || !signature) return false;
  const want = Buffer.from(signBody(body, key));
  const got = Buffer.from(signature);
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}

type AuthHook = {
  type?: string;
  operation?: "creation" | "override" | "refresh" | "deletion";
  success?: boolean;
  connectionId?: string;
  providerConfigKey?: string;
  tags?: Record<string, string>;
  error?: { type?: string; description?: string };
};

const UUID_LEN = 36;
const looksLikeId = (s: unknown): s is string => typeof s === "string" && s.length === UUID_LEN;

/** Record what Nango says happened to a connection. Returns what was done, for the log. */
export async function handleWebhook(hook: AuthHook, base: string): Promise<string> {
  if (hook.type !== "auth" || !hook.connectionId || !hook.providerConfigKey) return "ignored";
  const orgId = hook.tags?.organization_id;
  const userId = hook.tags?.end_user_id;
  if (!looksLikeId(orgId) || !looksLikeId(userId)) return "ignored";
  const member = await query("SELECT 1 FROM memberships WHERE org_id = $1 AND user_id = $2", [orgId, userId]);
  if (!member.length) return "ignored";
  const remote: RemoteConnection = { connection_id: hook.connectionId, provider_config_key: hook.providerConfigKey, tags: hook.tags };
  const label = appOf(hook.providerConfigKey)?.label ?? hook.providerConfigKey;
  return withOrg(orgId, async (db) => {
    if (hook.operation === "deletion") {
      await db.query("DELETE FROM nango_connections WHERE nango_id = $1 AND user_id = $2", [hook.connectionId, userId]);
      return "deleted";
    }
    if (hook.success === false) {
      const message = `Sign-in to ${label} stopped working. Reconnect it.`;
      const r = await db.query<{ id: string }>("UPDATE nango_connections SET status = 'error', last_error = $3 WHERE nango_id = $1 AND user_id = $2 AND status = 'active' RETURNING id", [
        hook.connectionId,
        userId,
        message,
      ]);
      if (r.rows[0]) await notify(db, orgId, [userId], { kind: "app_broken", title: message, body: hook.error?.description ?? "Open Settings to reconnect.", link: "/settings#apps" }, base);
      return "broken";
    }
    if (hook.operation === "refresh") {
      await db.query("UPDATE nango_connections SET status = 'active', last_error = NULL WHERE nango_id = $1 AND user_id = $2", [hook.connectionId, userId]);
      return "refreshed";
    }
    const saved = await saveConnection(db, orgId, userId, remote, await allowedApps(orgId));
    return saved ? "saved" : "ignored";
  });
}

// ---------------------------------------------------------------------------
// Calls through Nango's proxy
// ---------------------------------------------------------------------------

export type ProxyInit = { method?: string; body?: unknown; headers?: Record<string, string>; baseUrl?: string };

/** Call the app's own API through Nango. Nango adds the sign-in. */
export async function proxy(conn: { nango_id: string; app: string }, path: string, init: ProxyInit = {}): Promise<Response> {
  if (!nangoOn()) throw new HttpError(BAD_REQUEST, "Connected apps are not set up on this server.");
  const extra = Object.fromEntries(Object.entries(init.headers ?? {}).map(([k, v]) => [`nango-proxy-${k}`, v]));
  const res = await fetch(`${nangoUrl()}/proxy/${path}`, {
    method: init.method ?? "GET",
    headers: {
      Authorization: `Bearer ${process.env.NANGO_SECRET_KEY}`,
      "Connection-Id": conn.nango_id,
      "Provider-Config-Key": conn.app,
      ...(init.body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(init.baseUrl ? { "Base-Url-Override": init.baseUrl } : {}),
      ...extra,
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  return res;
}

/** Proxy call that must succeed, as JSON. */
export async function proxyJson<T>(conn: { nango_id: string; app: string }, path: string, init: ProxyInit = {}): Promise<T> {
  const res = await proxy(conn, path, init);
  if (!res.ok) throw new NangoError(`${appOf(conn.app)?.label ?? conn.app} answered ${res.status}: ${(await res.text()).slice(0, ERROR_MAX)}`);
  return (await res.json()) as T;
}
