import "server-only";
import { visibleVaultSql } from "./access";
import { query, withOrg, type Db } from "./db";
import { searchEuLaw, type EuHit } from "./eulaw";
import { notify } from "./notifications";
import { BAD_REQUEST, HttpError, notFound } from "./errors";

// Regulation watch: new Federal Register and EUR-Lex documents on a firm's topics,
// and the signed contracts that may be affected. Neither source needs a key.

export const REG_SOURCES = ["federal_register", "eurlex"] as const;
export type RegSource = (typeof REG_SOURCES)[number];

export type RegHit = { ref: string; title: string; url: string; published_on: string };
export type Affected = { document_id: string; filename: string; vault_id: string; reason: string };
export type RegWatch = {
  id: string;
  source: RegSource;
  topic: string;
  checked_at: string | null;
  last_error: string | null;
  hits: (RegHit & { id: string; affected: Affected[]; affected_total: number })[];
  hits_total: number;
};

const TOPIC_MIN = 3;
const TOPIC_MAX = 120;
const TITLE_MAX = 400;
const WATCH_MAX = 20;
const PAGE_SIZE = 100;
const AFFECTED_MAX = 10;
const HITS_SHOWN = 10;
const LOOKBACK_DAYS = 30;
/** EUR-Lex can list a law weeks after the date on it, so each check looks back this much further. */
const EU_LATE_DAYS = 60;
const DAY_MS = 86_400_000;
const TIMEOUT_MS = 20_000;
const ISO_DAY = "YYYY-MM-DD".length;

const fedRegUrl = () => process.env.FEDREG_URL || "https://www.federalregister.gov/api/v1";
const isoDay = (d: Date) => d.toISOString().slice(0, ISO_DAY);

export function watchInput(body: Record<string, unknown>): { source: RegSource; topic: string } {
  const source = REG_SOURCES.find((s) => s === body.source);
  const topic = typeof body.topic === "string" ? body.topic.trim().slice(0, TOPIC_MAX) : "";
  if (!source) throw new HttpError(BAD_REQUEST, "Pick the Federal Register or EUR-Lex.");
  if (topic.length < TOPIC_MIN) throw new HttpError(BAD_REQUEST, "Write a topic to watch, such as \"data privacy\".");
  return { source, topic };
}

export async function addWatch(db: Db, orgId: string, userId: string, w: { source: RegSource; topic: string }): Promise<string> {
  const count = await db.query<{ n: string }>("SELECT count(*) AS n FROM reg_watches");
  if (Number(count.rows[0].n) >= WATCH_MAX) throw new HttpError(BAD_REQUEST, `A firm can watch up to ${WATCH_MAX} topics.`);
  const r = await db.query<{ id: string }>("INSERT INTO reg_watches (org_id, source, topic, created_by) VALUES ($1, $2, $3, $4) RETURNING id", [orgId, w.source, w.topic, userId]);
  return r.rows[0].id;
}

export async function removeWatch(db: Db, id: string): Promise<void> {
  const r = await db.query("DELETE FROM reg_watches WHERE id = $1", [id]);
  if (!r.rowCount) throw notFound("Watch");
}

/** The firm's watches as one person sees them: only contracts they can open are listed. */
export async function listWatches(db: Db, userId: string): Promise<RegWatch[]> {
  const w = await db.query<Omit<RegWatch, "hits">>(
    "SELECT id, source, topic, checked_at, last_error, (SELECT count(*)::int FROM reg_hits h WHERE h.watch_id = w.id) AS hits_total FROM reg_watches w ORDER BY created_at",
  );
  const h = await db.query<RegHit & { id: string; watch_id: string }>(
    `SELECT id, watch_id, ref, title, url, to_char(published_on, 'YYYY-MM-DD') AS published_on
       FROM (SELECT *, row_number() OVER (PARTITION BY watch_id ORDER BY published_on DESC NULLS LAST, created_at DESC) AS n FROM reg_hits) x
      WHERE n <= $1 ORDER BY n`,
    [HITS_SHOWN],
  );
  return w.rows.reduce<Promise<RegWatch[]>>(async (prev, x) => {
    const list = await prev;
    const affected = x.hits_total ? await affectedContracts(db, userId, x.topic) : { total: 0, contracts: [] };
    const hits = h.rows.filter((r) => r.watch_id === x.id).map((r) => ({ ...r, affected: affected.contracts, affected_total: affected.total }));
    return [...list, { ...x, hits }];
  }, Promise.resolve([]));
}

// ---------------------------------------------------------------------------
// Sources
// ---------------------------------------------------------------------------

type FedRegDoc = { document_number?: string; title?: string; html_url?: string; publication_date?: string };
type FedRegPage = { results?: FedRegDoc[]; total_pages?: number };

/** New Federal Register documents on a topic since a day, every page of them. */
export async function searchFederalRegister(topic: string, since: string, page = 1): Promise<RegHit[]> {
  const params = new URLSearchParams({ "conditions[term]": topic, "conditions[publication_date][gte]": since, per_page: String(PAGE_SIZE), page: String(page), order: "newest" });
  ["document_number", "title", "html_url", "publication_date"].forEach((f) => params.append("fields[]", f));
  const res = await fetch(`${fedRegUrl()}/documents.json?${params}`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`The Federal Register returned ${res.status}.`);
  const data = (await res.json()) as FedRegPage;
  const hits = (data.results ?? [])
    .filter((d) => d.document_number && d.title && d.html_url)
    .map((d) => ({ ref: d.document_number ?? "", title: d.title ?? "", url: d.html_url ?? "", published_on: (d.publication_date ?? "").slice(0, ISO_DAY) }));
  return page < (data.total_pages ?? 1) ? [...hits, ...(await searchFederalRegister(topic, since, page + 1))] : hits;
}

/** New EUR-Lex documents on a topic since a day, and any listed late. Ones seen before are saved only once. */
export async function searchEurLex(topic: string, since: string): Promise<RegHit[]> {
  const from = isoDay(new Date(Date.parse(since) - EU_LATE_DAYS * DAY_MS));
  const hits: EuHit[] = await searchEuLaw(topic, from);
  return hits
    .map((h) => ({ ref: h.celex, title: h.title, url: h.url, published_on: h.date.slice(0, ISO_DAY) }))
    .filter((h) => h.published_on >= from);
}

const SEARCH: Record<RegSource, (topic: string, since: string) => Promise<RegHit[]>> = {
  federal_register: searchFederalRegister,
  eurlex: searchEurLex,
};

/**
 * Signed contracts in tracked Vaults that talk about the topic, each with the passage that matched: the best
 * few, and how many there are. Only contracts this person can open count, so this runs for each reader.
 */
export async function affectedContracts(db: Db, userId: string, topic: string): Promise<{ total: number; contracts: Affected[] }> {
  const r = await db.query<Affected & { total: number }>(
    `SELECT x.document_id, x.filename, x.vault_id, x.total,
            ts_headline('english', x.text, plainto_tsquery('english', $1), 'MaxWords=24, MinWords=8, StartSel="", StopSel=""') AS reason
       FROM (SELECT b.*, count(*) OVER ()::int AS total
               FROM (SELECT DISTINCT ON (d.id) d.id AS document_id, d.filename, d.vault_id, c.text, ts_rank_cd(c.tsv, q) AS rank
                       FROM chunks c JOIN documents d ON d.id = c.document_id JOIN vaults v ON v.id = d.vault_id,
                            plainto_tsquery('english', $1) q
                      WHERE v.tracks_contracts AND d.status = 'ready' AND c.tsv @@ q AND ${visibleVaultSql("v", "$2")}
                      ORDER BY d.id, ts_rank_cd(c.tsv, q) DESC) b
              ORDER BY b.rank DESC, b.filename LIMIT $3) x`,
    [topic, userId, AFFECTED_MAX],
  );
  return { total: r.rows[0]?.total ?? 0, contracts: r.rows.map(({ total: _total, ...a }) => a) };
}

const SOURCE_NAME: Record<RegSource, string> = { federal_register: "the Federal Register", eurlex: "EUR-Lex" };

/** A source that is down is noted on the watch and tried again at the next check. */
async function tryFetch(source: RegSource, run: () => Promise<RegHit[]>): Promise<RegHit[] | null> {
  try {
    return await run();
  } catch (err) {
    console.error(`[reg-watch] ${source}: ${(err as Error).message}`);
    return null;
  }
}

type WatchRow = { id: string; source: RegSource; topic: string; checked_at: Date | null; created_by: string | null };

/** Check one firm's watches. New documents are saved once and the person who set the watch is told. */
export async function checkWatches(orgId: string, base: string, now = new Date()): Promise<number> {
  const watches = await withOrg(orgId, async (db) => (await db.query<WatchRow>("SELECT id, source, topic, checked_at, created_by FROM reg_watches")).rows);
  return watches.reduce(async (prev, w) => {
    const n = await prev;
    const since = isoDay(w.checked_at ?? new Date(now.getTime() - LOOKBACK_DAYS * DAY_MS));
    const found = await tryFetch(w.source, () => SEARCH[w.source](w.topic, since));
    if (!found) {
      const message = `Whitlock couldn't reach ${SOURCE_NAME[w.source]}. It will try again at the next check.`;
      await withOrg(orgId, (db) => db.query("UPDATE reg_watches SET last_error = $2 WHERE id = $1", [w.id, message]));
      return n;
    }
    const added = await withOrg(orgId, async (db) => {
      const fresh = await found.reduce(async (p, h) => {
        const list = await p;
        const r = await db.query<{ id: string }>(
          `INSERT INTO reg_hits (org_id, watch_id, ref, title, url, published_on) VALUES ($1, $2, $3, $4, $5, NULLIF($6, '')::date)
           ON CONFLICT (watch_id, ref) DO NOTHING RETURNING id`,
          [orgId, w.id, h.ref, h.title.slice(0, TITLE_MAX), h.url, h.published_on],
        );
        return r.rows[0] ? [...list, h] : list;
      }, Promise.resolve<RegHit[]>([]));
      await db.query("UPDATE reg_watches SET checked_at = $2, last_error = NULL WHERE id = $1", [w.id, now]);
      if (fresh.length && w.created_by) {
        const { total } = await affectedContracts(db, w.created_by, w.topic);
        const contracts = total ? ` ${total} signed contract${total === 1 ? "" : "s"} may be affected.` : "";
        await notify(db, orgId, [w.created_by], { kind: "reg_watch", title: `New on "${w.topic}": ${fresh[0].title}`.slice(0, TITLE_MAX), body: `${fresh.length} new document${fresh.length === 1 ? "" : "s"}.${contracts}`, link: "/dates#watch" }, base);
      }
      return fresh.length;
    });
    return n + added;
  }, Promise.resolve(0));
}

/** Why the last check of any watch failed, each reason once. */
export async function watchProblems(db: Db): Promise<string[]> {
  return (await db.query<{ last_error: string }>("SELECT DISTINCT last_error FROM reg_watches WHERE last_error IS NOT NULL")).rows.map((r) => r.last_error);
}

/** Job: check every firm's watches once a day. */
export async function regWatchJob(): Promise<void> {
  const firms = await query<{ id: string }>("SELECT id FROM organizations WHERE delete_after IS NULL");
  const base = process.env.APP_URL ?? "";
  await firms.reduce(async (prev, f) => {
    await prev;
    await checkWatches(f.id, base);
  }, Promise.resolve());
}
