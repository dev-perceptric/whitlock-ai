import "server-only";
import { requireDoc, visibleVaultSql } from "./access";
import { audit } from "./audit";
import { CLAUSE_INFO, readValues, type Clause, type ClauseValue } from "./clause-values";
import { query, withOrg, type Db } from "./db";
import { guessDocType } from "./doctype";
import { filingUrl, htmlToText, secFetch } from "./edgar";
import { enqueue } from "./jobs";
import { getDocumentPages } from "./vaults";

// Compare a contract's terms to the market (public contracts filed with the SEC as exhibit 10)
// and to the firm's own past contracts. The public index is shared by every firm; the firm's
// own numbers are only ever shown inside the firm, and only from Vaults the person can see.

/** Contract types with a public index, and the EDGAR search for each. */
export const MARKET_TYPES: Record<string, string> = {
  "Services Agreement": '"master services agreement"',
  "License Agreement": '"license agreement"',
  "Employment Agreement": '"employment agreement"',
  "Credit Agreement": '"credit agreement"',
  Lease: '"lease agreement"',
};
/** Firm contracts worth reading for the firm's own numbers. */
const FIRM_TYPES = [...Object.keys(MARKET_TYPES), "Agreement", "NDA", "Purchase Agreement"];

export const MARKET_EVERY_MS = 604_800_000; // weekly
/** New public contracts to add per type on each weekly run. 0 turns the public index off. */
export const marketPerType = () => Math.max(0, Number(process.env.MARKET_INDEX_PER_TYPE ?? 0) || 0);
const SEARCH_PAGE = 100;
const MAX_PAGES = 10;
const TITLE_MAX = 200;
const FIRM_PER_RUN = 200;
const EXAMPLES = 3;
const BUCKETS = 5;
const LOW_SHARE = 0.25;
const HIGH_SHARE = 0.75;
const PERCENT = 100;
const MIN_TEXT = 500;

const effts = () => {
  const base = process.env.SEC_EFTS_URL || "https://efts.sec.gov";
  return base.endsWith("/") ? base.slice(0, -1) : base;
};
/** Where filing documents are downloaded from. Links shown to people always point at sec.gov. */
const archives = (url: string) => (process.env.SEC_ARCHIVES_URL ? url.replace("https://www.sec.gov", process.env.SEC_ARCHIVES_URL) : url);

// ---------------------------------------------------------------------------
// Public index (EDGAR exhibit 10)
// ---------------------------------------------------------------------------

type Exhibit = { filingId: string; url: string; company: string; form: string; filed: string; title: string };
type SearchHit = { _id: string; _source: { ciks?: string[]; display_names?: string[]; form?: string; file_type?: string; file_description?: string; file_date?: string } };

// The " (CIK 0000006292)" tail EDGAR adds to company names. Matches " (CIK 0000006292)"; rejects "(CIK x)".
// https://regex101.com/?regex=%5Cs*%5C(CIK%20%5Cd%2B%5C)%24&testString=ACME%20CORP%20(CIK%200000006292)
const CIK_TAIL_RE = /\s*\(CIK \d+\)$/;

async function searchExhibits(phrase: string, page: number): Promise<Exhibit[]> {
  const params = new URLSearchParams({ q: phrase, forms: "8-K,10-K,10-Q", from: String(page * SEARCH_PAGE) });
  const res = await secFetch(`${effts()}/LATEST/search-index?${params}`);
  const data = (await res.json()) as { hits?: { hits?: SearchHit[] } };
  return (data.hits?.hits ?? []).flatMap((h) => {
    const cik = h._source.ciks?.[0] ?? "";
    const url = filingUrl(h._id, cik);
    if (!url || !(h._source.file_type ?? "").toUpperCase().startsWith("EX-10")) return [];
    return [
      {
        filingId: `${h._id}@${cik}`,
        url,
        company: (h._source.display_names?.[0] ?? "").replace(CIK_TAIL_RE, "").trim(),
        form: h._source.form ?? "",
        filed: h._source.file_date ?? "",
        title: (h._source.file_description ?? "").slice(0, TITLE_MAX),
      },
    ];
  });
}

async function indexExhibit(type: string, ex: Exhibit): Promise<boolean> {
  const text = htmlToText(await (await secFetch(archives(ex.url))).text());
  if (text.length < MIN_TEXT) return false;
  const title = ex.title || text.slice(0, TITLE_MAX).split("\n")[0];
  // Keep the exhibit only if it really is this kind of contract.
  if (guessDocType(title, text) !== type) return false;
  const values = await readValues(text);
  const r = await query<{ id: string }>(
    `INSERT INTO market_contracts (filing_id, url, company, form, filed_on, title, contract_type) VALUES ($1, $2, $3, $4, NULLIF($5, '')::date, $6, $7)
     ON CONFLICT (filing_id) DO NOTHING RETURNING id`,
    [ex.filingId, ex.url, ex.company, ex.form, ex.filed, title, type],
  );
  const id = r[0]?.id;
  if (!id) return false;
  await Promise.all(
    values.map((v) =>
      query("INSERT INTO market_clauses (contract_id, contract_type, clause, num, text, quote) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING", [id, type, v.clause, v.num, v.text, v.quote]),
    ),
  );
  return true;
}

/** Add up to `perType` new public contracts of each type to the index. Returns how many were added. */
export async function indexMarket(perType: number): Promise<number> {
  const added = await Object.entries(MARKET_TYPES).reduce<Promise<number>>(async (prev, [type, phrase]) => {
    const before = await prev;
    const forType = async (page: number, count: number): Promise<number> => {
      if (count >= perType || page >= MAX_PAGES) return count;
      const hits = await searchExhibits(phrase, page);
      if (!hits.length) return count;
      const known = new Set((await query<{ filing_id: string }>("SELECT filing_id FROM market_contracts WHERE filing_id = ANY($1)", [hits.map((h) => h.filingId)])).map((r) => r.filing_id));
      const fresh = hits.filter((h) => !known.has(h.filingId));
      const got = await fresh.reduce<Promise<number>>(async (p, ex) => {
        const n = await p;
        if (count + n >= perType) return n;
        const ok = await indexExhibit(type, ex).catch(() => false);
        return n + (ok ? 1 : 0);
      }, Promise.resolve(0));
      return forType(page + 1, count + got);
    };
    return before + (await forType(0, 0));
  }, Promise.resolve(0));
  return added;
}

/** How many public contracts the index holds, by type. */
export async function marketCounts(): Promise<{ contract_type: string; contracts: number }[]> {
  return query<{ contract_type: string; contracts: number }>("SELECT contract_type, count(*)::int AS contracts FROM market_contracts GROUP BY contract_type ORDER BY contract_type");
}

// ---------------------------------------------------------------------------
// The firm's own contracts
// ---------------------------------------------------------------------------

async function saveFirmValues(db: Db, orgId: string, documentId: string, version: number, type: string, values: ClauseValue[]): Promise<void> {
  await db.query("DELETE FROM clause_values WHERE document_id = $1", [documentId]);
  await Promise.all(
    values.map((v) =>
      db.query("INSERT INTO clause_values (org_id, document_id, contract_type, clause, num, text, quote) VALUES ($1, $2, $3, $4, $5, $6, $7)", [orgId, documentId, type, v.clause, v.num, v.text, v.quote]),
    ),
  );
  await markRead(db, orgId, documentId, version);
}

async function markRead(db: Db, orgId: string, documentId: string, version: number): Promise<void> {
  await db.query(
    `INSERT INTO clause_docs (org_id, document_id, version) VALUES ($1, $2, $3)
     ON CONFLICT (document_id) DO UPDATE SET version = $3, read_at = now()`,
    [orgId, documentId, version],
  );
}

// A contract that couldn't be read is kept as version 0 (real versions start at 1) and tried again a day later.
const UNREAD_VERSION = 0;
/** The firm's contracts that are new or changed since they were last read. $1 is the types. */
const PENDING_SQL = `FROM documents d LEFT JOIN clause_docs c ON c.document_id = d.id
        WHERE d.status = 'ready' AND d.doc_type = ANY($1) AND (c.document_id IS NULL OR c.version <> d.version)
          AND NOT (c.version IS NOT DISTINCT FROM ${UNREAD_VERSION} AND c.read_at > now() - interval '1 day')`;

/** Job: read the firm's contracts that are new or changed since they were last read. One that fails is skipped. Returns how many were read. */
export async function indexFirm(orgId: string, read = readValues): Promise<number> {
  const docs = await withOrg(orgId, (db) =>
    db.query<{ id: string; version: number; doc_type: string }>(
      `SELECT d.id, d.version, d.doc_type ${PENDING_SQL}
        ORDER BY d.created_at LIMIT $2`,
      [FIRM_TYPES, FIRM_PER_RUN],
    ),
  );
  return docs.rows.reduce<Promise<number>>(async (prev, d) => {
    const n = await prev;
    try {
      const text = (await withOrg(orgId, (db) => getDocumentPages(db, d.id))).join("\n");
      const values = await read(text);
      await withOrg(orgId, (db) => saveFirmValues(db, orgId, d.id, d.version, d.doc_type, values));
      return n + 1;
    } catch (err) {
      console.error(`clause values for document ${d.id}`, err);
      await withOrg(orgId, (db) => markRead(db, orgId, d.id, UNREAD_VERSION)).catch(() => undefined); // The file may be gone by now.
      return n;
    }
  }, Promise.resolve(0));
}

// ---------------------------------------------------------------------------
// Comparison
// ---------------------------------------------------------------------------

type Sample = { num: number | null; text: string; quote: string; title: string; link: string; source: string };
export type Example = { title: string; source: string; link: string; text: string; quote: string };
export type Distribution = {
  total: number;
  buckets: { text: string; count: number; pct: number }[];
  typical: { low: number; high: number; text: string; pct: number } | null;
  same: number;
  position: "lower" | "usual" | "higher" | null;
  summary: string;
  examples: Example[];
};
export type ClauseCompare = { clause: Clause; label: string; yours: ClauseValue; market: Distribution | null; firm: Distribution | null };
export type Comparison = { contractType: string; publicIndexed: boolean; items: ClauseCompare[]; firmPending: number };

const pct = (n: number, total: number) => Math.round((n / total) * PERCENT);

function rangeText(clause: Clause, low: number, high: number): string {
  const fees = CLAUSE_INFO[clause].unit === "x fees";
  const end = fees ? "x fees" : ` ${CLAUSE_INFO[clause].unit}`;
  if (low === high) return `${low}${end}`;
  return `${low}${fees ? "x" : ""} to ${high}${end}`;
}

/** The middle half of the values, and the share of all contracts inside it. */
function typicalRange(clause: Clause, nums: number[], total: number): { low: number; high: number; text: string; pct: number } {
  const low = nums[Math.floor(LOW_SHARE * (nums.length - 1))];
  const high = nums[Math.ceil(HIGH_SHARE * (nums.length - 1))];
  return { low, high, text: rangeText(clause, low, high), pct: pct(nums.filter((n) => n >= low && n <= high).length, total) };
}

function positionOf(num: number, typical: { low: number; high: number }): "lower" | "usual" | "higher" {
  if (num < typical.low) return "lower";
  return num > typical.high ? "higher" : "usual";
}

/** How far an example is from this contract's value: the same value first, then the closest number. */
function distanceOf(x: Sample, yours: ClauseValue): number {
  if (x.text === yours.text) return -1;
  return x.num !== null && yours.num !== null ? Math.abs(x.num - yours.num) : Number.MAX_SAFE_INTEGER;
}

/** Spread of values, where this contract sits, and the closest examples. */
export function distribution(clause: Clause, yours: ClauseValue, samples: Sample[], whose: string, typeName: string): Distribution | null {
  if (!samples.length) return null;
  const total = samples.length;
  const counts = samples.reduce<Map<string, number>>((m, s) => m.set(s.text, (m.get(s.text) ?? 0) + 1), new Map());
  const buckets = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, BUCKETS)
    .map(([text, count]) => ({ text, count, pct: pct(count, total) }));
  const nums = samples.map((s) => s.num).filter((n): n is number => n !== null).sort((a, b) => a - b);
  const typical = CLAUSE_INFO[clause].numeric && nums.length ? typicalRange(clause, nums, total) : null;
  const same = counts.get(yours.text) ?? 0;
  const position = typical && yours.num !== null ? positionOf(yours.num, typical) : null;
  const plural = `${total} ${whose} ${typeName}${total === 1 ? "" : "s"}`;
  const summary = typical ? `${typical.pct}% of ${plural} use ${typical.text}.` : `${pct(same, total)}% of ${plural} have the same ${CLAUSE_INFO[clause].noun} (${yours.text}).`;
  const distance = (x: Sample) => distanceOf(x, yours);
  const examples = [...samples]
    .sort((a, b) => distance(a) - distance(b))
    .slice(0, EXAMPLES)
    .map((s) => ({ title: s.title, source: s.source, link: s.link, text: s.text, quote: s.quote }));
  return { total, buckets, typical, same, position, summary, examples };
}

async function marketSamples(type: string, clause: Clause): Promise<Sample[]> {
  const rows = await query<{ num: string | null; text: string; quote: string; title: string; company: string; url: string; filed_on: Date | null }>(
    `SELECT c.num, c.text, c.quote, m.title, m.company, m.url, m.filed_on FROM market_clauses c JOIN market_contracts m ON m.id = c.contract_id
      WHERE c.contract_type = $1 AND c.clause = $2`,
    [type, clause],
  );
  return rows.map((r) => ({
    num: r.num === null ? null : Number(r.num),
    text: r.text,
    quote: r.quote,
    title: r.title || "Exhibit 10",
    link: r.url,
    source: [r.company, r.filed_on ? r.filed_on.toISOString().slice(0, "yyyy".length) : ""].filter(Boolean).join(", "),
  }));
}

async function firmSamples(db: Db, userId: string, type: string, clause: Clause, exclude: string): Promise<Sample[]> {
  const r = await db.query<{ num: string | null; text: string; quote: string; filename: string; id: string; vault_id: string; vault: string }>(
    `SELECT c.num, c.text, c.quote, d.filename, d.id, d.vault_id, v.name AS vault FROM clause_values c
       JOIN documents d ON d.id = c.document_id JOIN vaults v ON v.id = d.vault_id
      WHERE c.contract_type = $2 AND c.clause = $3 AND c.document_id <> $4 AND ${visibleVaultSql("v", "$1")}`,
    [userId, type, clause, exclude],
  );
  return r.rows.map((x) => ({ num: x.num === null ? null : Number(x.num), text: x.text, quote: x.quote, title: x.filename, link: `/vault/${x.vault_id}/documents/${x.id}`, source: x.vault }));
}

/** Compare one contract's terms to public contracts and to the firm's own. */
export async function compareDocument(orgId: string, userId: string, documentId: string): Promise<Comparison> {
  const { doc, text } = await withOrg(orgId, async (db) => {
    const d = await requireDoc(db, userId, documentId, "see");
    const t = await db.query<{ doc_type: string; version: number }>("SELECT doc_type, version FROM documents WHERE id = $1", [documentId]);
    return { doc: { ...d, ...t.rows[0] }, text: (await getDocumentPages(db, documentId)).join("\n") };
  });
  const values = await readValues(text);
  const type = doc.doc_type || "Agreement";
  await withOrg(orgId, (db) => saveFirmValues(db, orgId, documentId, doc.version, type, values));
  const typeName = type.toLowerCase();
  const items = await Promise.all(
    values.map(async (v) => {
      const firm = await withOrg(orgId, (db) => firmSamples(db, userId, type, v.clause, documentId));
      return {
        clause: v.clause,
        label: CLAUSE_INFO[v.clause].label,
        yours: v,
        market: distribution(v.clause, v, await marketSamples(type, v.clause), "public", typeName),
        firm: distribution(v.clause, v, firm, "of your firm's", typeName),
      };
    }),
  );
  const pending = await withOrg(orgId, async (db) => {
    const r = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n ${PENDING_SQL}`,
      [FIRM_TYPES],
    );
    await audit(db, orgId, userId, "market.compared", doc.filename, { documentId, clauses: values.length });
    return r.rows[0].n;
  });
  if (pending) await enqueue("clause-index", orgId, {}, { uniqueKey: `clause-index:${orgId}`, maxAttempts: 1 });
  return { contractType: type, publicIndexed: type in MARKET_TYPES, items, firmPending: pending };
}
