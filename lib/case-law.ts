import "server-only";
import { caseLawConfigured, lookupCitations, readOpinion, searchCases, type CaseHit, type CitationHit, type Opinion } from "./courtlistener";
import { citationsIn, coverage, keepOpinion, knownReporters, looksLikeReporter, lookupLibrary, readLibrary, searchLibrary, type CourtCoverage } from "./case-library";

// US case law for chat and citation checks. Whitlock's own library answers first. CourtListener's
// website, which allows only so many requests a day, is asked about what the library does not hold.

const FEW_HITS = 3;
const MAX_HITS = 8;
const HALF = MAX_HITS / 2;

/** Case law works with a CourtListener token, with a loaded library, or with both. */
export const caseLawReady = async (): Promise<boolean> => caseLawConfigured() || (await coverage()).length > 0;

const oldest = (courts: CourtCoverage[]) => courts.map((c) => c.through).sort()[0];

export type CaseSearch = { court?: string; after?: string; before?: string; newest?: boolean };
/** `note` tells the assistant what was searched, so it does not read silence as "no such case". */
export type CaseResults = { hits: CaseHit[]; note: string };

type Part = { hits: CaseHit[]; failed: string };
async function attempt(run: () => Promise<CaseHit[]>): Promise<Part> {
  try {
    return { hits: await run(), failed: "" };
  } catch (err) {
    console.error("case search", err);
    return { hits: [], failed: (err as Error).message };
  }
}
const NOTHING: Part = { hits: [], failed: "" };

export async function findCases(q: string, opts: CaseSearch = {}): Promise<CaseResults> {
  const held = await coverage();
  if (!held.length) return { hits: await searchCases(q, opts), note: "" };

  const asked = (opts.court ?? "").split(" ").filter(Boolean);
  const mine = asked.length ? held.filter((c) => asked.includes(c.id)) : held;
  const through = oldest(mine.length ? mine : held);
  const own = mine.length ? await attempt(() => searchLibrary(q, { courts: mine.map((c) => c.id), after: opts.after, before: opts.before })) : NOTHING;

  const outside = asked.length > mine.length;
  const wantLive = opts.newest || outside || own.hits.length < FEW_HITS || (opts.after ?? "") > through;
  const live = wantLive && caseLawConfigured() ? await attempt(() => searchCases(q, opts)) : NOTHING;
  const seen = new Set(own.hits.map((h) => h.opinionId));
  const extra = live.hits.filter((h) => !seen.has(h.opinionId));
  const hits = [...own.hits.slice(0, Math.max(HALF, MAX_HITS - extra.length)), ...extra].slice(0, MAX_HITS);
  if (!hits.length && own.failed && (live.failed || !caseLawConfigured())) throw new Error("Case law search is not working right now. Try again in a few minutes.");

  const didLive = wantLive && caseLawConfigured() && !live.failed;
  const scope = `Whitlock's library was searched: ${mine.map((c) => c.name).join("; ") || "none of the courts asked for"}, through ${through}.`;
  const rest = didLive
    ? "CourtListener was searched too, for other courts and newer cases."
    : wantLive
      ? "CourtListener could not be searched, so state courts, trial courts and newer cases were NOT covered. Say so in the answer."
      : "State courts, trial courts and newer cases were not searched. Name a court, or set newest to true, to search them.";
  return { hits, note: `${scope} ${rest}` };
}

const isDigits = (s: string) => s.length > 0 && Array.from(s).every((ch) => ch >= "0" && ch <= "9");

/** The text of one opinion, from the library when it is there. */
export async function readCase(opinionId: string): Promise<Opinion> {
  if (!isDigits(opinionId)) throw new Error("Not an opinion id.");
  const own = await readLibrary(opinionId).catch((err) => {
    console.error("case library", err);
    return null;
  });
  if (own) return own;
  const opinion = await readOpinion(opinionId);
  await keepOpinion(opinionId, opinion).catch((err) => console.error("case library", err));
  return opinion;
}

/** The text with these stretches turned to spaces. Every other character keeps its place. */
const blankOut = (text: string, parts: { start: number; end: number }[]) =>
  parts.reduce((t, p) => t.slice(0, p.start) + " ".repeat(p.end - p.start) + t.slice(p.end), text);

/** Find every case citation in the text and look each one up. */
export async function lookupAll(text: string): Promise<CitationHit[]> {
  if (!(await coverage()).length) return lookupCitations(text);
  const own = await lookupLibrary(text);
  const rest = blankOut(text, own);
  const left = citationsIn(rest);
  if (!left.length) return own;
  if (caseLawConfigured()) {
    try {
      return [...own, ...(await lookupCitations(rest))].sort((a, b) => a.start - b.start);
    } catch (err) {
      console.error("citation lookup", err);
    }
  }
  // Without CourtListener, a citation the library does not hold cannot be called false: it may be from another court.
  const reporters = await knownReporters(left);
  const unknown = left
    .filter((c) => reporters.has(c.key.split("|")[1]) || looksLikeReporter(c))
    .map(({ citation, start, end }) => ({ citation, start, end, status: "unknown" as const, cases: [] }));
  return [...own, ...unknown].sort((a, b) => a.start - b.start);
}
