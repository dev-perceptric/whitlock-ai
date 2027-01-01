import "server-only";
import { htmlToText } from "./edgar";
import { BAD_GATEWAY, HttpError } from "./errors";

// US case law from CourtListener's website (Free Law Project). lib/case-law.ts tries Whitlock's
// own library first. Its API needs a free token:
// set COURTLISTENER_TOKEN. COURTLISTENER_URL can point at a test server.

const TIMEOUT_MS = 30_000;
const MAX_HITS = 8;
const SNIPPET_CHARS = 400;
const OK = 200;
const NOT_FOUND = 404;
const AMBIGUOUS = 300;
const TOO_MANY = 429;
/** CourtListener reads up to 64,000 characters in one citation lookup. */
const LOOKUP_CHARS = 60_000;
/** Each piece of a longer text starts this much before the last one ended, so a citation on the line is whole in one of them. */
const LOOKUP_OVERLAP = 200;

const base = () => {
  const url = process.env.COURTLISTENER_URL || "https://www.courtlistener.com";
  return url.endsWith("/") ? url.slice(0, -1) : url;
};
export const caseLawConfigured = () => Boolean(process.env.COURTLISTENER_TOKEN);

export async function clFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = process.env.COURTLISTENER_TOKEN;
  if (!token) throw new Error("Case law needs a CourtListener token. Ask your Whitlock admin to set COURTLISTENER_TOKEN.");
  // HttpErrors, so the person sees what went wrong.
  const res = await fetch(`${base()}${path}`, {
    ...init,
    headers: { Authorization: `Token ${token}`, Accept: "application/json", ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch((err) => {
    console.error("CourtListener", err);
    throw new HttpError(BAD_GATEWAY, "Whitlock couldn't reach CourtListener. Please try again in a few minutes.");
  });
  if (res.status === TOO_MANY) throw new HttpError(TOO_MANY, "CourtListener's request limit has been reached. Try again later.");
  if (res.status === NOT_FOUND) throw new HttpError(NOT_FOUND, "CourtListener has nothing under that number.");
  if (!res.ok) throw new HttpError(BAD_GATEWAY, `CourtListener returned ${res.status}.`);
  return res;
}

/** The public page for a case. */
export const caseUrl = (absoluteUrl: string) => `https://www.courtlistener.com${absoluteUrl.startsWith("/") ? absoluteUrl : `/${absoluteUrl}`}`;

export type CaseHit = { opinionId: string; name: string; court: string; date: string; citation: string; url: string; snippet: string };

type SearchResult = {
  caseName?: string;
  court?: string;
  dateFiled?: string;
  absolute_url?: string;
  citation?: string[];
  opinions?: { id?: number; snippet?: string }[];
};

/** Search court opinions. Words in quotes search for the exact phrase. */
export async function searchCases(q: string, opts: { court?: string; after?: string; before?: string } = {}): Promise<CaseHit[]> {
  const params = new URLSearchParams({ q, type: "o", order_by: "score desc" });
  if (opts.court) params.set("court", opts.court);
  if (opts.after) params.set("filed_after", opts.after);
  if (opts.before) params.set("filed_before", opts.before);
  const data = (await (await clFetch(`/api/rest/v4/search/?${params}`)).json()) as { results?: SearchResult[] };
  return (data.results ?? [])
    .filter((r) => r.opinions?.[0]?.id && r.absolute_url)
    .slice(0, MAX_HITS)
    .map((r) => ({
      opinionId: String(r.opinions?.[0]?.id),
      name: r.caseName ?? "Unnamed case",
      court: r.court ?? "",
      date: r.dateFiled ?? "",
      citation: r.citation?.[0] ?? "",
      url: caseUrl(r.absolute_url ?? ""),
      snippet: htmlToText(r.opinions?.[0]?.snippet ?? "").slice(0, SNIPPET_CHARS),
    }));
}

const isDigits = (s: string) => s.length > 0 && Array.from(s).every((ch) => ch >= "0" && ch <= "9");

export type Opinion = { name: string; url: string; text: string };

/** The text of one opinion. */
export async function readOpinion(opinionId: string): Promise<Opinion> {
  if (!isDigits(opinionId)) throw new Error("Not an opinion id.");
  const o = (await (await clFetch(`/api/rest/v4/opinions/${opinionId}/`)).json()) as {
    plain_text?: string;
    html_with_citations?: string;
    html?: string;
    absolute_url?: string;
    cluster?: string;
  };
  const text = o.plain_text?.trim() || htmlToText(o.html_with_citations || o.html || "");
  const cluster = o.cluster ? ((await (await clFetch(new URL(o.cluster).pathname)).json()) as { case_name?: string; absolute_url?: string }) : null;
  return { name: cluster?.case_name ?? "Opinion", url: caseUrl(cluster?.absolute_url ?? o.absolute_url ?? ""), text };
}

export type CitationStatus = "found" | "not_found" | "ambiguous" | "unknown";
export type CitationHit = {
  citation: string;
  start: number;
  end: number;
  status: CitationStatus;
  cases: { name: string; url: string; date: string; opinionId: string }[];
};

type LookupRow = {
  citation: string;
  start_index: number;
  end_index: number;
  status: number;
  clusters?: { case_name?: string; absolute_url?: string; date_filed?: string; sub_opinions?: string[] }[];
};

const STATUS: Record<number, CitationStatus> = { [OK]: "found", [NOT_FOUND]: "not_found", [AMBIGUOUS]: "ambiguous" };

/** Find every case citation in the text and look each one up. A long text goes in pieces, one at a time. */
export async function lookupCitations(text: string, from = 0): Promise<CitationHit[]> {
  const end = from + LOOKUP_CHARS;
  const hits = (await lookupPiece(text.slice(from, end))).map((h) => ({ ...h, start: h.start + from, end: h.end + from }));
  if (end >= text.length) return hits;
  const next = end - LOOKUP_OVERLAP;
  const mine = hits.filter((h) => h.start < next);
  const done = mine.at(-1)?.end ?? 0;
  return [...mine, ...(await lookupCitations(text, next)).filter((h) => h.start >= done)];
}

async function lookupPiece(text: string): Promise<CitationHit[]> {
  const res = await clFetch("/api/rest/v4/citation-lookup/", { method: "POST", body: new URLSearchParams({ text }) });
  const rows = (await res.json()) as LookupRow[];
  return rows.map((r) => ({
    citation: r.citation,
    start: r.start_index,
    end: r.end_index,
    status: STATUS[r.status] ?? "unknown",
    cases: (r.clusters ?? []).map((c) => ({
      name: c.case_name ?? "",
      url: caseUrl(c.absolute_url ?? ""),
      date: c.date_filed ?? "",
      opinionId: (c.sub_opinions?.[0] ?? "").split("/").filter(Boolean).at(-1) ?? "",
    })),
  }));
}
