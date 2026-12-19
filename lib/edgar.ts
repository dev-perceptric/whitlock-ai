import "server-only";

// SEC EDGAR: public company filings. Free, no key. The SEC asks every client to
// send a User-Agent that names the tool and a contact, and to stay under 10
// requests a second.

const UA = process.env.SEC_USER_AGENT || "Whitlock/1.0 (support@askwhitlock.com)";
const MIN_GAP_MS = 120;
const TIMEOUT_MS = 20_000;
const MAX_HITS = 10;
let lastCall = 0;

/** Fetch from the SEC, at most about 8 requests a second, with the User-Agent the SEC asks for. */
export async function secFetch(url: string): Promise<Response> {
  const wait = lastCall + MIN_GAP_MS - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastCall = Date.now();
  const res = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "application/json, text/html;q=0.9, */*;q=0.5" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`SEC EDGAR returned ${res.status}.`);
  return res;
}

export type FilingHit = {
  id: string; // "<accession>:<file name>@<cik>"
  company: string;
  form: string;
  fileType: string;
  description: string;
  filed: string;
  url: string;
};

// An SEC accession number. Matches "0000006292-08-000054"; rejects "6292-08-54".
// Test: https://regex101.com/?regex=%5E%5Cd%7B10%7D-%5Cd%7B2%7D-%5Cd%7B6%7D%24&testString=0000006292-08-000054
const ACCESSION_RE = /^\d{10}-\d{2}-\d{6}$/;
// A plain file name with no slashes. Matches "ex10-2.htm"; rejects "../x.htm".
// Test: https://regex101.com/?regex=%5E%5B%5Cw.-%5D%7B1%2C120%7D%24&testString=ex10-2.htm
const FILE_RE = /^[\w.-]{1,120}$/;
// A CIK company number. Matches "0000006292"; rejects "12a".
// Test: https://regex101.com/?regex=%5E%5Cd%7B1%2C10%7D%24&testString=0000006292
const CIK_RE = /^\d{1,10}$/;
// Every dash in an accession number. In "0000006292-08-000054" it matches both dashes.
// Test: https://regex101.com/?regex=-&testString=0000006292-08-000054
const DASH_RE = /-/g;
// The " (CIK 0000006292)" tail EDGAR adds to company names. Matches " (CIK 0000006292)"; rejects "(CIK x)".
// Test: https://regex101.com/?regex=%5Cs%2B%5C(CIK%20%5Cd%2B%5C)%24&testString=ACME%20CORP%20%20(CIK%200000006292)
const CIK_TAIL_RE = /\s+\(CIK \d+\)$/;

/** Build the sec.gov URL for a filing document from its search id. Returns null for a bad id. */
export function filingUrl(id: string, cik: string): string | null {
  const [adsh, file] = id.split(":");
  if (!ACCESSION_RE.test(adsh ?? "") || !FILE_RE.test(file ?? "") || !CIK_RE.test(cik)) return null;
  return `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${adsh.replace(DASH_RE, "")}/${file}`;
}

type SearchHit = {
  _id: string;
  _source: { ciks?: string[]; display_names?: string[]; form?: string; file_type?: string; file_description?: string; file_date?: string };
};

function toFilingHit(h: SearchHit): FilingHit | null {
  const cik = h._source.ciks?.[0] ?? "";
  const url = filingUrl(h._id, cik);
  if (!url) return null;
  return {
    id: `${h._id}@${cik}`,
    company: (h._source.display_names?.[0] ?? "").replace(CIK_TAIL_RE, "").trim(),
    form: h._source.form ?? "",
    fileType: h._source.file_type ?? "",
    description: h._source.file_description ?? "",
    filed: h._source.file_date ?? "",
    url,
  };
}

/** EDGAR full-text search, newest filings first. `forms` is a comma list like "10-K,8-K". */
export async function searchFilings(query: string, opts: { forms?: string; company?: string; from?: string; to?: string } = {}): Promise<FilingHit[]> {
  const params = new URLSearchParams({ q: query });
  if (opts.forms) params.set("forms", opts.forms);
  if (opts.company) params.set("entityName", opts.company);
  if (opts.from || opts.to) {
    params.set("dateRange", "custom");
    params.set("startdt", opts.from || "2001-01-01");
    params.set("enddt", opts.to || new Date().toISOString().slice(0, "yyyy-mm-dd".length));
  }
  const res = await secFetch(`https://efts.sec.gov/LATEST/search-index?${params}`);
  const data = (await res.json()) as { hits?: { hits?: SearchHit[] } };
  return (data.hits?.hits ?? [])
    .map(toFilingHit)
    .filter((h): h is FilingHit => h !== null)
    .sort((a, b) => b.filed.localeCompare(a.filed))
    .slice(0, MAX_HITS);
}

/** Turn a filing id from searchFilings ("<accession>:<file>@<cik>") into its URL. */
export function urlForFilingId(filingId: string): string | null {
  const at = filingId.lastIndexOf("@");
  if (at < 0) return null;
  return filingUrl(filingId.slice(0, at), filingId.slice(at + 1));
}

/** Download a filing document and return its plain text. */
export async function readFiling(url: string): Promise<string> {
  if (!url.startsWith("https://www.sec.gov/Archives/edgar/data/")) throw new Error("Not an SEC filing URL.");
  const res = await secFetch(url);
  return htmlToText(await res.text());
}

// Each pair turns one piece of HTML into plain text, in order.
type Replacer = string | ((match: string, group: string) => string);
const ENTITIES: Record<string, string> = { nbsp: " ", "#160": " ", amp: "&", lt: "<", gt: ">", quot: '"' };
const HTML_RULES: [RegExp, Replacer][] = [
  // A whole <script> or <style> block. Matches "<style>p{}</style>"; rejects "<p>style</p>".
  // Test: https://regex101.com/?flavor=javascript&flags=gi&regex=%3C%28script%7Cstyle%29%5B%5Cs%5CS%5D%2A%3F%3C%5C%2F%5C1%3E&testString=%3Cstyle%3Ep%7B%7D%3C%2Fstyle%3E
  [/<(script|style)[\s\S]*?<\/\1>/gi, " "],
  // A line break or the end of a block tag. Matches "<br />" and "</p>"; rejects "</span>".
  // Test: https://regex101.com/?flavor=javascript&flags=gi&regex=%3Cbr%5Cs%2A%5C%2F%3F%3E%7C%3C%5C%2F%28%3F%3Ap%7Cdiv%7Ctr%7Cli%7Ch%5B1-6%5D%7Ctable%29%3E&testString=%3Cbr%20%2F%3E%3C%2Fp%3E
  [/<br\s*\/?>|<\/(?:p|div|tr|li|h[1-6]|table)>/gi, "\n"],
  // Any other tag. Matches "<span class=x>"; rejects "a < b".
  // Test: https://regex101.com/?flavor=javascript&flags=g&regex=%3C%5B%5E%3E%5D%2B%3E&testString=%3Cspan%20class%3Dx%3E
  [/<[^>]+>/g, " "],
  // A named entity we decode. Matches "&amp;" and "&nbsp;"; rejects "&amp".
  // Test: https://regex101.com/?flavor=javascript&flags=gi&regex=%26%28nbsp%7C%23160%7Camp%7Clt%7Cgt%7Cquot%29%3B&testString=%26amp%3B%20%26nbsp%3B
  [/&(nbsp|#160|amp|lt|gt|quot);/gi, (_m, name) => ENTITIES[name.toLowerCase()]],
  // A numeric entity. Matches "&#8217;"; rejects "&#x2019;".
  // Test: https://regex101.com/?flavor=javascript&flags=g&regex=%26%23%28%5Cd%2B%29%3B&testString=%26%238217%3B
  [/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n))],
  // Runs of spaces or tabs. Matches "   "; rejects a newline.
  // Test: https://regex101.com/?flavor=javascript&flags=g&regex=%5B%20%5Ct%5D%2B&testString=a%20%20%20b
  [/[ \t]+/g, " "],
  // Several blank lines in a row. Matches "\n \n\n"; rejects a single newline.
  // Test: https://regex101.com/?flavor=javascript&flags=g&regex=%5Cn%5Cs%2A%5Cn%5Cs%2A&testString=a%0A%20%0A%0Ab
  [/\n\s*\n\s*/g, "\n\n"],
];

export function htmlToText(html: string): string {
  return HTML_RULES.reduce((text, [re, to]) => text.replace(re, to as (m: string, g: string) => string), html).trim();
}
