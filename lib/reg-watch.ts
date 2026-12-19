import "server-only";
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
export type RegWatch = { id: string; source: RegSource; topic: string; checked_at: string | null; hits: (RegHit & { id: string; affected: Affected[] })[] };

const TOPIC_MIN = 3;
const TOPIC_MAX = 120;
const TITLE_MAX = 400;
const WATCH_MAX = 20;
const PER_CHECK = 20;
const AFFECTED_MAX = 10;
const HITS_SHOWN = 10;
const LOOKBACK_DAYS = 30;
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

export async function listWatches(db: Db): Promise<RegWatch[]> {
  const w = await db.query<Omit<RegWatch, "hits">>("SELECT id, source, topic, checked_at FROM reg_watches ORDER BY created_at");
  const h = await db.query<RegHit & { id: string; watch_id: string; affected: Affected[] }>(
    `SELECT id, watch_id, ref, title, url, to_char(published_on, 'YYYY-MM-DD') AS published_on, affected
       FROM (SELECT *, row_number() OVER (PARTITION BY watch_id ORDER BY published_on DESC NULLS LAST, created_at DESC) AS n FROM reg_hits) x
      WHERE n <= $1`,
    [HITS_SHOWN],
  );
  return w.rows.map((x) => ({ ...x, hits: h.rows.filter((r) => r.watch_id === x.id) }));
}

// ---------------------------------------------------------------------------
// Sources
// ---------------------------------------------------------------------------

type FedRegDoc = { document_number?: string; title?: string; html_url?: string; publication_date?: string };

/** New Federal Register documents on a topic since a day. */
export async function searchFederalRegister(topic: string, since: string): Promise<RegHit[]> {
  const params = new URLSearchParams({ "conditions[term]": topic, "conditions[publication_date][gte]": since, per_page: String(PER_CHECK), order: "newest" });
  ["document_number", "title", "html_url", "publication_date"].forEach((f) => params.append("fields[]", f));
  const res = await fetch(`${fedRegUrl()}/documents.json?${params}`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`The Federal Register returned ${res.status}.`);
  const data = (await res.json()) as { results?: FedRegDoc[] };
  return (data.results ?? [])
    .filter((d) => d.document_number && d.title && d.html_url)
    .map((d) => ({ ref: d.document_number ?? "", title: d.title ?? "", url: d.html_url ?? "", published_on: (d.publication_date ?? "").slice(0, ISO_DAY) }));
}

/** New EUR-Lex documents on a topic since a day. */
export async function searchEurLex(topic: string, since: string): Promise<RegHit[]> {
  const hits: EuHit[] = await searchEuLaw(topic);
  return hits
    .map((h) => ({ ref: h.celex, title: h.title, url: h.url, published_on: h.date.slice(0, ISO_DAY) }))
    .filter((h) => h.published_on >= since)
    .slice(0, PER_CHECK);
}

const SEARCH: Record<RegSource, (topic: string, since: string) => Promise<RegHit[]>> = {
  federal_register: searchFederalRegister,
  eurlex: searchEurLex,
};

/** Signed contracts in tracked Vaults that talk about the topic, each with the passage that matched. */
export async function affectedContracts(db: Db, topic: string): Promise<Affected[]> {
  const r = await db.query<Affected>(
    `SELECT DISTINCT ON (d.id) d.id AS document_id, d.filename, d.vault_id,
            ts_headline('english', c.text, q, 'MaxWords=24, MinWords=8, StartSel="", StopSel=""') AS reason
       FROM chunks c JOIN documents d ON d.id = c.document_id JOIN vaults v ON v.id = d.vault_id,
            plainto_tsquery('english', $1) q
      WHERE v.tracks_contracts AND d.status = 'ready' AND c.tsv @@ q
      ORDER BY d.id, ts_rank_cd(c.tsv, q) DESC
      LIMIT $2`,
    [topic, AFFECTED_MAX],
  );
  return r.rows;
}

/** A source that is down is skipped today and tried again tomorrow. */
async function tryFetch(run: () => Promise<RegHit[]>): Promise<RegHit[] | null> {
  try {
    return await run();
  } catch {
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
    const found = await tryFetch(() => SEARCH[w.source](w.topic, since));
    if (!found) return n;
    const added = await withOrg(orgId, async (db) => {
      const affected = found.length ? await affectedContracts(db, w.topic) : [];
      const fresh = await found.reduce(async (p, h) => {
        const list = await p;
        const r = await db.query<{ id: string }>(
          `INSERT INTO reg_hits (org_id, watch_id, ref, title, url, published_on, affected) VALUES ($1, $2, $3, $4, $5, NULLIF($6, '')::date, $7)
           ON CONFLICT (watch_id, ref) DO NOTHING RETURNING id`,
          [orgId, w.id, h.ref, h.title.slice(0, TITLE_MAX), h.url, h.published_on, JSON.stringify(affected)],
        );
        return r.rows[0] ? [...list, h] : list;
      }, Promise.resolve<RegHit[]>([]));
      await db.query("UPDATE reg_watches SET checked_at = $2 WHERE id = $1", [w.id, now]);
      if (fresh.length && w.created_by) {
        const contracts = affected.length ? ` ${affected.length} signed contract${affected.length === 1 ? "" : "s"} may be affected.` : "";
        await notify(db, orgId, [w.created_by], { kind: "reg_watch", title: `New on "${w.topic}": ${fresh[0].title}`.slice(0, TITLE_MAX), body: `${fresh.length} new document${fresh.length === 1 ? "" : "s"}.${contracts}`, link: "/dates#watch" }, base);
      }
      return fresh.length;
    });
    return n + added;
  }, Promise.resolve(0));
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
