import "server-only";
import { query, withTx } from "./db";
import { caseUrl, type CaseHit, type CitationHit, type Opinion } from "./courtlistener";

// Whitlock's own copy of US court opinions (docs/CASE-LIBRARY.md). Public data shared by
// every firm, loaded by scripts/load-cases.ts. lib/case-law.ts decides when to use it.

const MAX_HITS = 8;
const SNIPPET_CHARS = 400;
/** As much of an opinion as scripts/load-cases.ts makes searchable. */
const HEADLINE_CHARS = 300_000;
const SEARCH_MS = 12_000;
/** Room to list every matching opinion. With Postgres's 4 MB a common word overflows it, and each opinion is read again: 15 s instead of 0.6 s. */
const SEARCH_MEMORY = "64MB";
/** A search ranks the matches other courts cite most and the newest ones, not every match. */
const MOST_CITED = 1500;
const NEWEST = 500;
/** An exact phrase is checked by opening each opinion that has its words. The search stops at the counts above, or after this many. */
const PHRASE_CHECKS = 60_000;
const PHRASE_CHECKS_NEWEST = 20_000;
/**
 * What the index can answer alone: each phrase loosened to "all of these words", and words to leave out ignored.
 * FULL_MATCH then applies the full search. With only words to leave out ('T' or ''), the search stays as it is.
 * Matches the "<->" and "<2>" that hold a phrase together; rejects "&" and "|".
 * https://regex101.com/?regex=%3C%28-%7C%5B0-9%5D%2B%29%3E&flags=g&testString=%27statut%27%20%3C2%3E%20%27limit%27
 */
const LOOSE = "CASE WHEN querytree(q) IN ('T', '') THEN q ELSE regexp_replace(querytree(q), '<(-|[0-9]+)>', '&', 'g')::tsquery END";
const FULL_MATCH = "(SELECT o.words @@ q.q FROM case_library_opinions o, q WHERE o.id = f.id)";
/**
 * How close the words are to each other, less for a long opinion, more for one that courts cite often.
 * The two numbers were picked by comparing results on 177,500 real opinions.
 */
const SCORE = "ts_rank_cd(o.words, q.q) / sqrt(100 + length(o.words)) * (1 + ln(1 + o.cited_by) / 3)";
const COVERAGE_MS = 300_000;
const KEEP_DAYS = 90;

export type CourtCoverage = { id: string; name: string; through: string; opinions: number };

let known: { at: number; courts: CourtCoverage[] } | null = null;

/** The courts in the library, and the date each is complete through. Empty when nothing is loaded. */
export async function coverage(): Promise<CourtCoverage[]> {
  if (known && Date.now() - known.at < COVERAGE_MS) return known.courts;
  try {
    const courts = await query<CourtCoverage>("SELECT id, name, snapshot::text AS through, opinions FROM case_library_courts ORDER BY id");
    known = { at: Date.now(), courts };
    return courts;
  } catch (err) {
    console.error("case library", err);
    return [];
  }
}

const dayText = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });

/** What the library holds, for the Settings page. */
export function libraryNote(courts: CourtCoverage[]): string {
  const total = courts.reduce((sum, c) => sum + c.opinions, 0).toLocaleString("en-US");
  const through = dayText(courts.map((c) => c.through).sort()[0]);
  return `Whitlock’s case library holds ${total} opinions from ${courts.length === 1 ? courts[0].name : `${courts.length} courts`}, through ${through}.`;
}

/** Forget what is loaded, so the next search looks again. For tests. */
export const forgetCoverage = () => {
  known = null;
};

const isDissent = "(o.kind LIKE '040%')";
const caseLink = (id: string, slug: string) => caseUrl(`/opinion/${id}/${slug || "case"}/`);

type HitRow = { id: string; cluster_id: string; name: string; slug: string; court: string; decided: string | null; status: string; dissent: boolean; citation: string | null; snippet: string };

/** "Dissent" and "Unpublished" change what a case can be cited for, so they stay with its name. */
const tagged = (name: string, dissent: boolean, status: string) =>
  [name, ...(dissent ? ["(dissenting opinion)"] : []), ...(status === "Unpublished" ? ["(unpublished)"] : [])].join(" ");

export type LibrarySearch = { courts: string[]; after?: string; before?: string };

/** Search the library. Words in quotes search for the exact phrase. One result for each case. */
export async function searchLibrary(q: string, { courts, after, before }: LibrarySearch): Promise<CaseHit[]> {
  const rows = await withTx(async (db) => {
    await db.query(`SET LOCAL statement_timeout = ${SEARCH_MS}`);
    await db.query(`SET LOCAL work_mem = '${SEARCH_MEMORY}'`);
    const res = await db.query<HitRow>(
      `WITH q AS (SELECT q, ${LOOSE} AS loose FROM websearch_to_tsquery('english', $1) AS q),
       found AS MATERIALIZED (
         SELECT o.id, o.cited_by, o.decided FROM case_library_opinions o, q
          WHERE o.words @@ q.loose AND o.court = ANY($2)
            AND ($3::date IS NULL OR o.decided >= $3) AND ($4::date IS NULL OR o.decided <= $4)),
       pool AS (
         (SELECT id FROM (SELECT id FROM found ORDER BY cited_by DESC LIMIT ${PHRASE_CHECKS}) f WHERE ${FULL_MATCH} LIMIT ${MOST_CITED})
         UNION (SELECT id FROM (SELECT id FROM found ORDER BY decided DESC NULLS LAST LIMIT ${PHRASE_CHECKS_NEWEST}) f WHERE ${FULL_MATCH} LIMIT ${NEWEST})),
       ranked AS (
         SELECT DISTINCT ON (o.cluster_id) o.id, o.cluster_id, ${isDissent} AS dissent,
                ${SCORE} AS score
           FROM case_library_opinions o JOIN pool USING (id), q
          ORDER BY o.cluster_id, ${isDissent}, score DESC),
       top AS (SELECT * FROM ranked ORDER BY score DESC LIMIT ${MAX_HITS})
       SELECT t.id, t.cluster_id, t.dissent, c.name, c.slug, k.name AS court, c.decided::text AS decided, c.status,
              (SELECT label FROM case_library_citations x WHERE x.cluster_id = c.id ORDER BY split_part(x.key, '|', 2) = 'us' DESC, x.kind, x.label LIMIT 1) AS citation,
              ts_headline('english', left(o.text, ${HEADLINE_CHARS}), q.q, 'StartSel="", StopSel="", MaxFragments=2, MaxWords=35, MinWords=12') AS snippet
         FROM top t
         JOIN case_library_opinions o ON o.id = t.id
         JOIN case_library_clusters c ON c.id = t.cluster_id
         JOIN case_library_courts k ON k.id = c.court, q
        ORDER BY t.score DESC`,
      [q, courts, after || null, before || null],
    );
    return res.rows;
  });
  return rows.map((r) => ({
    opinionId: r.id,
    name: tagged(r.name, r.dissent, r.status),
    court: r.court,
    date: r.decided ?? "",
    citation: r.citation ?? "",
    url: caseLink(r.cluster_id, r.slug),
    // Any run of spaces and line ends. Matches "a \n b"; rejects "ab". https://regex101.com/?regex=%5Cs%2B&flags=g&testString=a%20%20b
    snippet: r.snippet.replace(/\s+/g, " ").trim().slice(0, SNIPPET_CHARS),
  }));
}

/** An opinion from the library, or one read from CourtListener in the last 90 days. */
export async function readLibrary(opinionId: string): Promise<Opinion | null> {
  const mine = await query<{ name: string; slug: string; cluster_id: string; status: string; dissent: boolean; text: string }>(
    `SELECT c.name, c.slug, c.status, o.cluster_id, ${isDissent} AS dissent, o.text
       FROM case_library_opinions o JOIN case_library_clusters c ON c.id = o.cluster_id WHERE o.id = $1`,
    [opinionId],
  );
  if (mine.length) return { name: tagged(mine[0].name, mine[0].dissent, mine[0].status), url: caseLink(mine[0].cluster_id, mine[0].slug), text: mine[0].text };
  const kept = await query<Opinion>("SELECT name, url, text FROM case_library_reads WHERE id = $1 AND read_at > now() - make_interval(days => $2)", [opinionId, KEEP_DAYS]);
  return kept[0] ?? null;
}

/** Keep an opinion that was read from CourtListener. */
export async function keepOpinion(opinionId: string, o: Opinion): Promise<void> {
  await query(
    `INSERT INTO case_library_reads (id, name, url, text) VALUES ($1, $2, $3, $4)
     ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, url = EXCLUDED.url, text = EXCLUDED.text, read_at = now()`,
    [opinionId, o.name, o.url, o.text],
  );
}

// A reporter citation: volume, reporter, page.
// Matches "410 U.S. 113" and "93 F. Supp. 2d 1201"; rejects "Section 12 applies" and "347 U.S. at 495".
// https://regex101.com/?regex=%5Cb%28%5Cd%7B1%2C4%7D%29%5Cs%2B%28%5BA-Z%5D%5BA-Za-z.%27%E2%80%99%20%5D%7B0%2C18%7D%3F%28%3F%3A%5Cs%3F%282d%7C3d%7C4th%7C5th%29%29%3F%29%5Cs%2B%28%5Cd%7B1%2C5%7D%29%5Cb&flags=g&testString=410%20U.S.%20113%0A93%20F.%20Supp.%202d%201201%0ASection%2012%20applies%0A347%20U.S.%20at%20495
const CITATION = /\b(\d{1,4})\s+([A-Z][A-Za-z.'’ ]{0,18}?(?:\s?(?:2d|3d|4th|5th))?)\s+(\d{1,5})\b/g;

/** scripts/load-cases.ts makes the same key. */
const keyOf = (volume: string, reporter: string, page: string) =>
  // Anything but letters and digits. Matches the dots and space in "U. S."; rejects "us2d".
  // https://regex101.com/?regex=%5B%5Ea-z0-9%5D&flags=g&testString=u.%20s.%0Aus2d
  `${volume}|${reporter.toLowerCase().replace(/[^a-z0-9]/g, "")}|${page}`;

export type FoundCitation = { citation: string; start: number; end: number; key: string };

/** Everything in the text written like a citation. */
export const citationsIn = (text: string): FoundCitation[] =>
  Array.from(text.matchAll(CITATION), (m) => ({ citation: m[0], start: m.index, end: m.index + m[0].length, key: keyOf(m[1], m[2], m[3]) }));

type CiteRow = { key: string; name: string; slug: string; cluster_id: string; decided: string | null; opinion_id: string | null };

/** The citations in the text that are in the library. The others are left out. */
export async function lookupLibrary(text: string): Promise<CitationHit[]> {
  const cites = citationsIn(text);
  if (!cites.length) return [];
  const rows = await query<CiteRow>(
    `SELECT x.key, c.name, c.slug, c.id AS cluster_id, c.decided::text AS decided,
            (SELECT o.id FROM case_library_opinions o WHERE o.cluster_id = c.id ORDER BY o.kind, o.id LIMIT 1) AS opinion_id
       FROM case_library_citations x JOIN case_library_clusters c ON c.id = x.cluster_id
      WHERE x.key = ANY($1) ORDER BY c.cited_by DESC`,
    [[...new Set(cites.map((c) => c.key))]],
  );
  const byKey = Map.groupBy(rows, (r) => r.key);
  return cites.flatMap(({ citation, start, end, key }) => {
    const cases = byKey.get(key);
    if (!cases) return [];
    return [
      {
        citation,
        start,
        end,
        status: cases.length > 1 ? ("ambiguous" as const) : ("found" as const),
        cases: cases.map((c) => ({ name: c.name, url: caseLink(c.cluster_id, c.slug), date: c.decided ?? "", opinionId: c.opinion_id ?? "" })),
      },
    ];
  });
}

// Abbreviations between two numbers that are not case reporters: laws, rules, dates and law reviews.
// Matches "usc", "cfr", "jan" and "harvlrev"; rejects "calapp4th".
// https://regex101.com/?regex=%5E%28%3F%3Ausc%5Ba-z%5D*%7Ccfr%7Cfedreg%7Cstat%7Cnos%3F%7Cjan%7Cfeb%7Cmar%7Capr%7Cjun%7Cjul%7Caug%7Csept%3F%7Coct%7Cnov%7Cdec%29%24%7Clrev%24%7Clj%24&testString=harvlrev
const NOT_A_REPORTER = /^(?:usc[a-z]*|cfr|fedreg|stat|nos?|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)$|lrev$|lj$/;

/** Written like a reporter, such as "Cal. App. 4th": an abbreviation with a dot. "40 Blue Widgets 12" is not. */
export const looksLikeReporter = (c: FoundCitation): boolean => c.citation.includes(".") && !NOT_A_REPORTER.test(c.key.split("|")[1]);

/** Is this written with a reporter the library knows, like "U.S." or "F.3d"? */
export async function knownReporters(cites: FoundCitation[]): Promise<Set<string>> {
  const names = [...new Set(cites.map((c) => c.key.split("|")[1]))];
  const checks = await Promise.all(
    names.map(async (name) => ((await query("SELECT 1 FROM case_library_citations WHERE split_part(key, '|', 2) = $1 LIMIT 1", [name])).length ? name : "")),
  );
  return new Set(checks.filter(Boolean));
}
