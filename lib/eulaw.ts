import "server-only";
import { htmlToText } from "./edgar";

// EU law from the EU Publications Office: titles come from its SPARQL endpoint,
// full text from CELLAR. Neither needs a key. EU_SPARQL_URL and EU_CELLAR_URL
// can point at a test server.

const TIMEOUT_MS = 60_000;
const MAX_HITS = 8;
/** Laws per page when reading everything since a day. */
const PAGE_SIZE = 200;
const MAX_WORDS = 6;
const MIN_WORD = 2;
const MAX_ARTICLES = 12;
const MIN_TITLE_WORDS = 4;
const TITLE_STARTS = ["REGULATION", "DIRECTIVE", "DECISION", "COMMISSION", "COUNCIL", "JUDGMENT", "ORDER OF THE"];

const trimSlash = (url: string) => (url.endsWith("/") ? url.slice(0, -1) : url);
const sparqlUrl = () => process.env.EU_SPARQL_URL || "https://publications.europa.eu/webapi/rdf/sparql";
const cellarUrl = () => trimSlash(process.env.EU_CELLAR_URL || "https://publications.europa.eu/resource/celex");

export type EuHit = { celex: string; title: string; date: string; url: string };
export type EuPart = { label: string; text: string; url: string };
export type EuText = { celex: string; title: string; url: string; parts: EuPart[]; articles: number; /** Articles asked for that the law does not have. */ missing: string[] };

const isAlnum = (ch: string) => (ch >= "0" && ch <= "9") || (ch.toLowerCase() >= "a" && ch.toLowerCase() <= "z");
const isDigit = (ch: string) => ch >= "0" && ch <= "9";

/** The EUR-Lex page for a law, or one of its articles. */
export const eurLexUrl = (celex: string, article?: string) =>
  `https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:${celex}${article ? `#art_${article}` : ""}`;

/** Lower-case search words with only letters and digits, so they are safe inside the query. */
export function searchWords(q: string): string[] {
  const cleaned = Array.from(q.toLowerCase(), (ch) => (isAlnum(ch) ? ch : " ")).join("");
  return cleaned
    .split(" ")
    .filter((w) => w.length >= MIN_WORD)
    .slice(0, MAX_WORDS);
}

function titleQuery(words: string[], since: string, offset: number): string {
  const filters = words.map((w) => `CONTAINS(LCASE(STR(?title)), "${w}")`).join(" && ");
  return `PREFIX cdm: <http://publications.europa.eu/ontology/cdm#>
SELECT DISTINCT ?celex ?title ?date WHERE {
  ?work cdm:resource_legal_id_celex ?celex .
  ?exp cdm:expression_belongs_to_work ?work ; cdm:expression_title ?title ;
       cdm:expression_uses_language <http://publications.europa.eu/resource/authority/language/ENG> .
  OPTIONAL { ?work cdm:work_date_document ?date }
  FILTER(STRSTARTS(STR(?celex), "3") || STRSTARTS(STR(?celex), "6"))
  FILTER(!CONTAINS(STR(?celex), "_"))
  FILTER(${filters})${since ? `\n  FILTER(STR(?date) >= "${since}")` : ""}
} ORDER BY DESC(?date) ?celex LIMIT ${since ? PAGE_SIZE : MAX_HITS}${offset ? ` OFFSET ${offset}` : ""}`;
}

type Binding = Record<string, { value: string } | undefined>;

/**
 * Search the titles of EU regulations, directives, decisions (CELEX sector 3) and court rulings (sector 6).
 * Returns the newest few, or with `since` (a day as YYYY-MM-DD) every one dated from that day.
 */
export async function searchEuLaw(q: string, since = "", offset = 0): Promise<EuHit[]> {
  const words = searchWords(q);
  if (!words.length) return [];
  const url = `${sparqlUrl()}?${new URLSearchParams({ query: titleQuery(words, since, offset) })}`;
  const res = await fetch(url, { headers: { Accept: "application/sparql-results+json" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`The EU law search returned ${res.status}.`);
  const data = (await res.json()) as { results?: { bindings?: Binding[] } };
  const rows = data.results?.bindings ?? [];
  const hits = rows
    .filter((b) => b.celex?.value)
    .map((b) => {
      const celex = b.celex?.value ?? "";
      return { celex, title: (b.title?.value ?? "").split("#").join(" - "), date: b.date?.value ?? "", url: eurLexUrl(celex) };
    });
  return since && rows.length === PAGE_SIZE ? [...hits, ...(await searchEuLaw(q, since, offset + PAGE_SIZE))] : hits;
}

const isCelex = (s: string) => s.length > 0 && Array.from(s).every((ch) => isAlnum(ch) || ch === "_" || ch === "(" || ch === ")");

/** "Article 12" or "Article 12a" on its own line starts an article. Returns "12" or "12a", or null. */
export function articleNumber(line: string): string | null {
  const t = line.trim();
  if (!t.startsWith("Article ")) return null;
  const n = t.slice("Article ".length).trim();
  if (!n || !isDigit(n[0]) || !Array.from(n).every(isAlnum)) return null;
  return n;
}

/** Split a law's text into the part before Article 1 and one part per article. */
export function splitArticles(text: string): { label: string; article: string | null; text: string }[] {
  return text.split("\n").reduce<{ label: string; article: string | null; text: string }[]>((parts, line) => {
    const n = articleNumber(line);
    if (n) return [...parts, { label: `Article ${n}`, article: n, text: line.trim() }];
    if (!parts.length) return [{ label: "Recitals", article: null, text: line }];
    const last = parts[parts.length - 1];
    return [...parts.slice(0, -1), { ...last, text: `${last.text}\n${line}` }];
  }, []);
}

/** Read an EU law in English. With articles, returns only those; otherwise the first articles. */
export async function readEuLaw(celex: string, articles: string[] = []): Promise<EuText> {
  if (!isCelex(celex)) throw new Error("Not a CELEX number.");
  const res = await fetch(`${cellarUrl()}/${encodeURIComponent(celex)}`, {
    headers: { Accept: "application/xhtml+xml, text/html", "Accept-Language": "eng" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    redirect: "follow",
  });
  if (!res.ok) throw new Error(`EUR-Lex returned ${res.status} for ${celex}.`);
  const text = htmlToText(await res.text());
  const all = splitArticles(text);
  const wanted = new Set(articles.map((a) => a.trim().toLowerCase()));
  const numbered = all.filter((p) => p.article);
  const picked = wanted.size ? numbered.filter((p) => wanted.has((p.article ?? "").toLowerCase())) : numbered.slice(0, MAX_ARTICLES);
  const lines = (all[0]?.text ?? "").split("\n").map((l) => l.trim());
  const title =
    lines.find((l) => TITLE_STARTS.some((w) => l.toUpperCase().startsWith(w))) ?? lines.find((l) => l.split(" ").length >= MIN_TITLE_WORDS) ?? celex;
  const have = new Set(numbered.map((p) => (p.article ?? "").toLowerCase()));
  // A court ruling has no articles, so its whole text is one part.
  const start = all.slice(0, 1).map((p) => (numbered.length ? p : { ...p, label: "Full text" }));
  const parts = (picked.length ? picked : start).map((p) => ({ label: p.label, text: p.text.trim(), url: eurLexUrl(celex, p.article ?? undefined) }));
  return { celex, title, url: eurLexUrl(celex), parts, articles: numbered.length, missing: [...wanted].filter((a) => a && !have.has(a)) };
}
