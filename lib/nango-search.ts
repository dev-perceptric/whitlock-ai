import "server-only";
import { withOrg } from "./db";
import { allowedApps, appOf, nangoOn, proxyJson, type NangoConnection } from "./nango";

// Apps the agent can search for the person who connected them: Notion, Confluence and Slack.

export type AppHit = { title: string; text: string; url: string; when: string };
export type SearchApp = { app: string; label: string; conn: Pick<NangoConnection, "nango_id" | "app"> };

const HITS = 8;
const TEXT_MAX = 600;
const NOTION_VERSION = "2022-06-28";
const SLACK_TS_MS = 1000;

type NotionPage = { url?: string; last_edited_time?: string; properties?: Record<string, { type?: string; title?: { plain_text?: string }[] }> };
type ConfluenceHit = { title?: string; excerpt?: string; url?: string; lastModified?: string };
type SlackMatch = { text?: string; permalink?: string; username?: string; ts?: string; channel?: { name?: string } };

const notionTitle = (p: NotionPage) =>
  Object.values(p.properties ?? {})
    .filter((v) => v.type === "title")
    .flatMap((v) => v.title ?? [])
    .map((t) => t.plain_text ?? "")
    .join("") || "Untitled page";

// Removes the highlight markers Confluence puts in excerpts. Matches "@@@hl@@@" and "@@@endhl@@@"; leaves "@@" alone.
// https://regex101.com/?regex=%40%40%40(end)%3Fhl%40%40%40&flags=g&testString=a%20%40%40%40hl%40%40%40word%40%40%40endhl%40%40%40%20%40%40
const HIGHLIGHT_RE = /@@@(end)?hl@@@/g;

// Quotes a phrase for Confluence CQL: drops double quotes and backslashes. Matches the '"' in 'say "hi"'; nothing in "hi".
// https://regex101.com/?regex=%5B%22%5C%5C%5D&flags=g&testString=say%20%22hi%22
const CQL_UNSAFE_RE = /["\\]/g;

const SEARCHERS: Record<string, (conn: SearchApp["conn"], q: string) => Promise<AppHit[]>> = {
  notion: async (conn, q) => {
    const r = await proxyJson<{ results: NotionPage[] }>(conn, "v1/search", { method: "POST", body: { query: q, page_size: HITS }, headers: { "Notion-Version": NOTION_VERSION } });
    return r.results.map((p) => ({ title: notionTitle(p), text: "", url: p.url ?? "", when: p.last_edited_time ?? "" }));
  },
  confluence: async (conn, q) => {
    const cql = `text ~ "${q.replace(CQL_UNSAFE_RE, " ")}"`;
    const r = await proxyJson<{ results: ConfluenceHit[]; _links?: { base?: string } }>(conn, `wiki/rest/api/search?${new URLSearchParams({ cql, limit: String(HITS) })}`);
    const base = r._links?.base ?? "";
    return r.results.map((h) => ({ title: h.title ?? "Page", text: (h.excerpt ?? "").replace(HIGHLIGHT_RE, ""), url: `${base}${h.url ?? ""}`, when: h.lastModified ?? "" }));
  },
  slack: async (conn, q) => {
    const r = await proxyJson<{ ok?: boolean; error?: string; messages?: { matches?: SlackMatch[] } }>(conn, `api/search.messages?${new URLSearchParams({ query: q, count: String(HITS) })}`);
    return (r.messages?.matches ?? []).map((m) => ({
      title: `${m.username ?? "Someone"} in #${m.channel?.name ?? "channel"}`,
      text: m.text ?? "",
      url: m.permalink ?? "",
      when: m.ts ? new Date(Number(m.ts) * SLACK_TS_MS).toISOString() : "",
    }));
  },
};

export const SEARCH_APP_KEYS = Object.keys(SEARCHERS);

/** The search apps this person connected and the firm still allows. */
export async function searchAppsFor(orgId: string, userId: string): Promise<SearchApp[]> {
  if (!nangoOn()) return [];
  const allowed = await allowedApps(orgId);
  const rows = await withOrg(orgId, async (db) =>
    (await db.query<{ app: string; nango_id: string }>("SELECT app, nango_id FROM nango_connections WHERE user_id = $1 AND status = 'active' AND app = ANY($2)", [userId, SEARCH_APP_KEYS])).rows,
  );
  return rows.filter((r) => allowed.includes(r.app)).map((r) => ({ app: r.app, label: appOf(r.app)?.label ?? r.app, conn: { nango_id: r.nango_id, app: r.app } }));
}

export async function searchApp(app: SearchApp, q: string): Promise<AppHit[]> {
  const hits = await SEARCHERS[app.app](app.conn, q);
  return hits.slice(0, HITS).map((h) => ({ ...h, text: h.text.slice(0, TEXT_MAX) }));
}

/** True when the question names a connected app, so the agent should run. */
export const mentionsApp = (question: string, apps: SearchApp[]) => apps.some((a) => question.toLowerCase().includes(a.label.toLowerCase()));
