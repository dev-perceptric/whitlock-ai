import { drugIn, drugKey, isPerson, named, nameWords, providerKey, resultCovers, sameNamed, sameSpecialty, testKey, type Named } from "./care-names";
import { orgKey } from "./fact-text";
import { findGaps, type Gap, type MathFact } from "./injury-math";

export { sameProvider, specialtyOf } from "./care-names";

// Finds what an injury case's records point to but do not hold: a visit with no bill, a referral
// nobody followed up, a scan with no result, skipped pages. The reader pulls out clues and facts,
// and these fixed rules compare them. Nothing here is stored, so reading a new file closes the
// gaps it fills. No server code here, so the browser and the tests can use it too.

/** What a clue in a record shows.
 * chart: these pages are this provider's own record of care.
 * service: a date of care that a provider's own bill charges for.
 * care: care by someone else, mentioned here.
 * referral, test, prescription: something ordered. result, fill: it was done.
 * page: a page number printed on the page, such as "3 of 9". */
export const CLUE_KINDS = ["chart", "service", "care", "referral", "test", "result", "prescription", "fill", "page"] as const;
export type ClueKind = (typeof CLUE_KINDS)[number];
export type Clue = {
  kind: ClueKind;
  provider: string;
  /** Clinicians who work there, split by ";". */
  people: string;
  specialty: string;
  /** The test, the medicine, or the page number. */
  what: string;
  date: string | null;
  /** The last date, when a bill covers a stretch of time. */
  end_date: string | null;
  document_id: string;
  filename: string;
  page: number;
  quote: string;
};
export type FinderFact = MathFact & { filename: string | null; page: number | null; quote: string; source: "ai" | "person" };

export const MISSING_KINDS = ["bill", "records", "provider", "gap", "referral", "result", "prescription", "pages"] as const;
export type MissingKind = (typeof MISSING_KINDS)[number];
export type MissingSource = { document_id: string | null; filename: string | null; page: number | null; quote: string };
export type MissingItem = {
  kind: MissingKind;
  title: string;
  why: string;
  /** What an answer is saved under. A line for three visits has three keys, so a fourth visit still shows. */
  keys: string[];
  sources: MissingSource[];
  /** Who would have it, or "" when the records name nobody. */
  provider: string;
  /** The days of care it is about, in order. A referral or a test has the day it was ordered. */
  dates: string[];
  /** What a letter asks for, with no full stop. */
  ask: string;
};
type Input = {
  facts: FinderFact[];
  clues: Clue[];
  incidentDate: string | null;
  /** How many pages each file has, so an unnumbered last page is not called missing. */
  pageCounts?: Record<string, number>;
  /** Keys a person has already settled. */
  answered?: ReadonlySet<string>;
};

/** A bill can be dated a few days after the visit. */
const NEAR_DAYS = 3;
const DAY_MS = 86_400_000;
const SOURCES_MAX = 6;
const MAX_PAGES = 2000;
/** These never write up a visit, so their bills need no records. */
const NO_VISIT_NOTE = ["pharmacy", "equipment"];
/** These bill on their own for care that another provider writes up. */
const WRITTEN_ELSEWHERE = ["radiology", "lab", "anesthesia", "emergency", "surgery center"];

const DATE: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" };
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", DATE);
const LONG_DATE: Intl.DateTimeFormatOptions = { ...DATE, month: "long" };
/** A date as a letter writes it. */
const written = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", LONG_DATE);
const and = (list: string[]) => (list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}` : (list[0] ?? ""));
const source = (c: MissingSource): MissingSource => ({ document_id: c.document_id, filename: c.filename, page: c.page, quote: c.quote });

/** One link per page. */
function sourcesOf(list: MissingSource[]): MissingSource[] {
  const seen = new Set<string>();
  return list
    .filter((s) => {
      const key = `${s.document_id}|${s.page}`;
      return !seen.has(key) && !!seen.add(key);
    })
    .slice(0, SOURCES_MAX)
    .map(source);
}

// ---------------------------------------------------------------------------
// Who is who
// ---------------------------------------------------------------------------

type Party = {
  /** Every name they go by, their clinicians included. */
  names: Named[];
  /** The practice or hospital alone. A surgeon can work at both, so clinicians never make two of them one. */
  places: Named[];
  label: string;
};
const meets = (a: Named[], b: Named[]) => a.some((x) => b.some((y) => sameNamed(x, y)));
const namesIn = (c: Pick<Clue, "provider" | "people" | "specialty">): Named[] =>
  [c.provider, ...c.people.split(";")]
    .map((n) => n.trim())
    .filter(Boolean)
    .map((n) => named(n, c.specialty));

const isScan = (names: Named[]) => names.some((n) => ["radiology", "lab"].includes(n.specialty));

const placesIn = (names: Named[]) => names.filter((n) => !isPerson(n.name));
/** The practice whose record a chart is, or the clinician when no practice is named. */
const placeOf = (chart: Clue) => placesIn(namesIn({ ...chart, people: "" }));

/**
 * Every name a provider goes by in the file: a doctor brings in the clinic, and the clinic its doctors.
 * A doctor with charts at two places goes with the one this mention is in, then with their own practice.
 */
function partyOf(own: Named[], charts: Clue[], documentId?: string | null): Party {
  const places = placesIn(own);
  const byPlace = charts.filter((c) => meets(places, placeOf(c)));
  const byAnyone = byPlace.length ? [] : charts.filter((c) => meets(own, namesIn(c)));
  const home = byAnyone.find((c) => c.document_id === documentId) ?? byAnyone.find((c) => !placeOf(c).some((n) => n.specialty === "hospital" || n.specialty === "emergency")) ?? byAnyone[0];
  const matches = home ? byAnyone.filter((c) => c === home || meets(placeOf(c), placeOf(home))) : byPlace;
  const known = matches.flatMap(placeOf);
  return { names: [...own, ...matches.flatMap(namesIn)], places: known.length ? [...(byPlace.length ? places : []), ...known] : places, label: matches[0]?.provider || own[0]?.name || "a provider with no name" };
}
/** The provider's name, or "" when the records give none. */
const nameOf = (p: Party) => (p.names.length ? p.label : "");
const sameParty = (a: Pick<Party, "names" | "places">, b: Pick<Party, "names" | "places">) => (a.places.length && b.places.length ? meets(a.places, b.places) : meets(a.names, b.names));

type Dated = { from: string | null; to: string | null; source: MissingSource; raise: boolean; /** A bill for a scan or a lab test. */ scan: boolean };
type Ledger = Party & { visits: Map<string, MissingSource[]>; services: Dated[] };

/** One entry per provider, with the visits their records show and the dates their bills charge for. */
function ledgers(visits: FinderFact[], services: { names: Named[]; document_id: string | null; dated: Dated }[], charts: Clue[]): Ledger[] {
  const list: Ledger[] = [];
  const entry = (own: Named[], documentId: string | null): Ledger => {
    const party = partyOf(own, charts, documentId);
    const found = list.find((l) => sameParty(l, party));
    if (found) {
      found.names.push(...party.names);
      found.places.push(...party.places);
      return found;
    }
    const made = { ...party, visits: new Map(), services: [] };
    list.push(made);
    return made;
  };
  visits.forEach((v) => {
    if (!v.happened_on) return;
    const l = entry([named(v.provider)], v.document_id);
    l.visits.set(v.happened_on, [...(l.visits.get(v.happened_on) ?? []), v]);
  });
  services.forEach((s) => entry(s.names, s.document_id).services.push(s.dated));
  return list;
}

const MIN_SHARED_DAYS = 2;
/**
 * A clinic can bill under its billing company's name, so its visits seem unbilled and its bills seem to have
 * no visits. When the two do the same kind of work and share most of their days, they are one provider.
 */
function joinBillingNames(books: Ledger[], charts: Clue[]): Ledger[] {
  const hasChart = (l: Ledger) => charts.some((c) => sameParty(l, { names: namesIn(c), places: placeOf(c) }));
  const kindsOf = (l: Ledger) => l.names.map((n) => n.specialty).filter(Boolean);
  const unbilled = books.filter((l) => l.visits.size && !l.services.length);
  const joined = new Set<Ledger>();
  books.filter((l) => l.services.length && !l.visits.size && !hasChart(l)).forEach((biller) => {
    const partners = unbilled.filter((l) => {
      const shared = [...l.visits.keys()].filter((d) => biller.services.some((s) => within(d, s))).length;
      const alike = !kindsOf(biller).length || kindsOf(biller).some((a) => kindsOf(l).some((b) => sameSpecialty(a, b)));
      return alike && shared >= MIN_SHARED_DAYS && shared * 2 > l.visits.size && shared * 2 > biller.services.length;
    });
    if (partners.length !== 1) return;
    const [clinic] = partners;
    clinic.names.push(...biller.names);
    clinic.places.push(...biller.places);
    clinic.services.push(...biller.services);
    joined.add(biller);
  });
  return books.filter((l) => !joined.has(l));
}

const within = (date: string, s: Pick<Dated, "from" | "to">, slack = 0) => !!s.from && Date.parse(date) >= Date.parse(s.from) - slack * DAY_MS && Date.parse(date) <= Date.parse(s.to ?? s.from) + slack * DAY_MS;

/**
 * The visits no bill covers, and the bills no visit covers. Exact dates are matched first. What is
 * left is then matched a few days apart, one to one, so a bill for Monday cannot hide Wednesday's visit.
 */
function unmatched(l: Ledger): { visits: string[]; services: Dated[] } {
  const dates = [...l.visits.keys()].sort();
  if (l.services.some((s) => !s.from)) return { visits: [], services: dates.length ? [] : l.services };
  const left = dates.filter((d) => !l.services.some((s) => within(d, s)));
  const loose = l.services.filter((s) => !dates.some((d) => within(d, s)));
  const services = loose.filter((s) => {
    const at = left.findIndex((d) => within(d, s, NEAR_DAYS));
    if (at >= 0) left.splice(at, 1);
    return at < 0;
  });
  return { visits: left, services };
}

// ---------------------------------------------------------------------------
// Page numbers
// ---------------------------------------------------------------------------

// A numbered page out of a total. Matches "Page 3 of 9", "Pg. 4/12" and "P. 003/012"; rejects "page 7".
// https://regex101.com/?flavor=javascript&regex=%5Cb%28%3F%3Apage%7Cpg%5C.%3F%7Cp%5C.%29%5Cs%2A%5B%3A%23%5D%3F%5Cs%2A0%2A%28%5Cd%7B1%2C4%7D%29%5Cs%2A%28%3F%3Aof%7C%5C%2F%29%5Cs%2A0%2A%28%5Cd%7B1%2C4%7D%29%5Cb&flags=gi&testString=Page%203%20of%209%20and%20Pg.%204%2F12%20not%20page%207
const PAGE_OF_RE = /\b(?:page|pg\.?|p\.)\s*[:#]?\s*0*(\d{1,4})\s*(?:of|\/)\s*0*(\d{1,4})\b/gi;
// The same with no word before it, alone on a line. Matches "- 2 of 5 -"; rejects "Pain is 5 of 10 today".
// https://regex101.com/?flavor=javascript&regex=%5E%5B%5Cs%5C-%5Cu2013%5Cu2014%7C%5B%28%5D%2A%28%5Cd%7B1%2C4%7D%29%5Cs%2Bof%5Cs%2B%28%5Cd%7B1%2C4%7D%29%5B%5Cs%5C-%5Cu2013%5Cu2014%7C%5C%5D%29%5D%2A%24&flags=i&testString=-%202%20of%205%20-
const ALONE_OF_RE = /^[\s\-\u2013\u2014|[(]*(\d{1,4})\s+of\s+(\d{1,4})[\s\-\u2013\u2014|\])]*$/i;
// A page number with no total, alone or at the end of a header. Matches "Page 7" and "Lakeside PT | Page 7"; rejects "See page 7 for the plan" and "continued on page 7".
// https://regex101.com/?flavor=javascript&regex=%28%3F%3A%5E%7C%5C%7C%7C%5Cs%7B2%2C%7D%29%5B%5Cs%5C-%5Cu2013%5Cu2014%5D%2A%28%3F%3Apage%7Cpg%5C.%3F%29%5Cs%2A%5B%3A%23%5D%3F%5Cs%2A%28%5Cd%7B1%2C4%7D%29%5B%5Cs%5C-%5Cu2013%5Cu2014%5D%2A%24&flags=i&testString=Lakeside%20PT%20%7C%20Page%207
const BARE_PAGE_RE = /(?:^|\||\s{2,})[\s\-\u2013\u2014]*(?:page|pg\.?)\s*[:#]?\s*(\d{1,4})[\s\-\u2013\u2014]*$/i;

/** The page numbers printed on a page: "3 of 9", or "7" when no total is given. */
export function pageLabels(text: string): string[] {
  const lines = text.split("\n");
  const pairs = lines.flatMap((line) => {
    const alone = ALONE_OF_RE.exec(line);
    return [...line.matchAll(PAGE_OF_RE), ...(alone ? [alone] : [])].map((m) => [Number(m[1]), Number(m[2])]);
  });
  const real = pairs.filter(([n, total]) => n >= 1 && n <= total && total <= MAX_PAGES);
  if (pairs.length) return [...new Set(real.map(([n, total]) => `${n} of ${total}`))];
  const bare = lines.flatMap((line) => BARE_PAGE_RE.exec(line)?.[1] ?? []).map(Number).filter((n) => n >= 1 && n <= MAX_PAGES);
  return bare.length ? [String(bare[0])] : [];
}

type Label = { n: number; clue: Clue };
/** Pages in a row that belong to one numbered set, and the numbers it lacks. */
type Run = { total: number | null; labels: Label[]; lost: number[] };

const numbers = (from: number, to: number) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
/** Numbers that are not printed, unless there are enough unnumbered pages there to be them. */
const lostIn = (from: number, to: number, unnumbered: number) => (unnumbered >= to - from + 1 ? [] : numbers(from, to));

function runsIn(clues: Clue[], pageCount: number | undefined): Run[] {
  const byTotal = Map.groupBy(clues, (c) => c.what.split(" of ")[1] ?? "");
  return [...byTotal].flatMap(([text, list]) => {
    const total = text ? Number(text) : null;
    const labels = list.map((clue) => ({ n: parseInt(clue.what, 10), clue })).sort((a, b) => a.clue.page - b.clue.page);
    const runs = labels.reduce<Label[][]>((acc, l) => {
      const run = acc[acc.length - 1];
      if (run && l.n >= run[run.length - 1].n) run.push(l);
      else acc.push([l]);
      return acc;
    }, []);
    return runs.map((run, i) => {
      const [first, last] = [run[0], run[run.length - 1]];
      const before = i ? runs[i - 1][runs[i - 1].length - 1].clue.page : 0;
      const after = i < runs.length - 1 ? runs[i + 1][0].clue.page : (pageCount ?? last.clue.page) + 1;
      const inside = run.slice(1).flatMap((l, k) => lostIn(run[k].n + 1, l.n - 1, l.clue.page - run[k].clue.page - 1));
      const ends = total === null ? [[], []] : [lostIn(1, first.n - 1, first.clue.page - before - 1), lostIn(last.n + 1, total, after - last.clue.page - 1)];
      return { total, labels: run, lost: [...ends[0], ...inside, ...ends[1]] };
    });
  });
}

/** Take away the pages that arrived elsewhere: another part of the same set, in this file or a later one. */
function joinRuns(runs: Run[], charts: Clue[]): Run[] {
  const has = (r: Run) => r.labels.map((l) => l.n);
  const writers = (r: Run) => charts.filter((c) => c.document_id === r.labels[0].clue.document_id).flatMap(namesIn);
  const partner = (r: Run, other: Run) => {
    if (other === r || r.total === null || other.total !== r.total || !other.lost.length || has(other).some((n) => has(r).includes(n))) return false;
    const [a, b] = [writers(r), writers(other)];
    return !a.length || !b.length || meets(a, b);
  };
  const joined = runs.map((r) => {
    const found = runs.filter((o) => partner(r, o));
    return { ...r, lost: r.lost.filter((n) => !found.some((o) => has(o).includes(n))), found };
  });
  // Two halves of one set would both report a page that neither has, so the first one speaks for both.
  return joined.filter((r, i) => !joined.slice(0, i).some((o) => o.found.includes(runs[i]) && r.lost.every((n) => o.lost.includes(n))));
}

/** "4 and 5", or "4 to 9" for a longer stretch. */
function pageList(list: number[]): string {
  const blocks = list.reduce<number[][]>((acc, n) => {
    const block = acc[acc.length - 1];
    if (block && n === block[block.length - 1] + 1) block.push(n);
    else acc.push([n]);
    return acc;
  }, []);
  return and(blocks.flatMap((b) => (b.length > 2 ? [`${b[0]} to ${b[b.length - 1]}`] : b.map(String))));
}

type About = { provider: string; dates: string[] };
function missingPages(clues: Clue[], charts: Clue[], pageCounts: Record<string, number>, about: (documentId: string) => About): MissingItem[] {
  const files = Map.groupBy(clues.filter((c) => c.kind === "page"), (c) => c.document_id);
  const runs = [...files].flatMap(([id, list]) => runsIn(list, pageCounts[id]));
  return joinRuns(runs, charts).flatMap((r) => {
    if (!r.lost.length) return [];
    const [first] = r.labels;
    const before = [...r.labels].reverse().find((l) => l.n < r.lost[0]) ?? first;
    const one = r.lost.length === 1;
    const { provider, dates } = about(first.clue.document_id);
    const care = dates.length ? ` of care ${dates.length > 1 ? `from ${written(dates[0])} to ${written(dates[dates.length - 1])}` : `on ${written(dates[0])}`}` : "";
    return [
      {
        kind: "pages" as const,
        title: `${one ? "Page" : "Pages"} ${pageList(r.lost)} ${one ? "is" : "are"} missing from ${first.clue.filename}`,
        why: r.total === null ? "The page numbers skip here." : `The pages are numbered 1 to ${r.total}, and ${one ? "this one isn't" : "these aren't"} in the file.`,
        keys: r.lost.map((n) => `pages|${first.clue.document_id}|${r.total ?? ""}|${first.clue.page}|${n}`),
        sources: sourcesOf([before.clue]),
        provider,
        dates,
        ask: `${one ? "Page" : "Pages"} ${pageList(r.lost)} of a ${r.total === null ? "" : `${r.total}-page `}record${care}, which ${one ? "was" : "were"} missing from the earlier copy`,
      },
    ];
  });
}

// ---------------------------------------------------------------------------
// The finder
// ---------------------------------------------------------------------------

type Mention = Clue & { as: "care" | "referral" };
type Group = { names: Named[]; mentions: Mention[] };

/** Mentions of the same provider, or of the same kind of care when no name is given, as one. */
function groupMentions(list: Mention[], charts: Clue[]): Group[] {
  const same = (g: Group, names: Named[]) =>
    meets(g.names, names) || (g.names.some((a) => names.some((b) => sameSpecialty(a.specialty, b.specialty) && (!nameWords(a.name).length || !nameWords(b.name).length))));
  return list.reduce<Group[]>((groups, m) => {
    const names = namesIn(m).length ? partyOf(namesIn(m), charts).names : [named(m.specialty, m.specialty)];
    const g = groups.find((x) => same(x, names));
    if (!g) return [...groups, { names: [...names], mentions: [m] }];
    g.names.push(...names);
    g.mentions.push(m);
    return groups;
  }, []);
}

/** Every record, bill, result and page that the file points to and does not hold. */
export function findMissing({ facts, clues, incidentDate, pageCounts = {}, answered = new Set() }: Input): MissingItem[] {
  const early = (date: string | null) => !!date && !!incidentDate && date < incidentDate;
  const of = (kind: ClueKind) => clues.filter((c) => c.kind === kind);
  const open = (key: string) => !answered.has(key);

  // Whose own records are here. Someone seen only before the accident does not count.
  const allCharts = of("chart");
  const byWriter = (v: FinderFact, charts: Clue[]) => charts.some((c) => c.document_id === v.document_id && meets([named(v.provider)], namesIn(c)));
  /** A charge line on a bill shows that a visit was charged for. It is not a record of the visit. */
  const chargeLine = (v: FinderFact) => {
    const line = orgKey(v.quote);
    return !!line && of("service").some((c) => c.document_id === v.document_id && c.page === v.page && c.date === v.happened_on && [[orgKey(c.quote), line], [line, orgKey(c.quote)]].some(([a, b]) => !!b && a.includes(b)));
  };
  const visits = facts.filter((f) => f.kind === "visit" && (f.source === "person" || !chargeLine(f)));
  const charted = visits.filter((v) => v.source === "person" || byWriter(v, allCharts));
  const seen = charted.filter((v) => v.happened_on && !early(v.happened_on));
  const charts = allCharts.filter((c) => {
    const own = charted.filter((v) => v.document_id === c.document_id && v.happened_on && meets([named(v.provider)], namesIn(c)));
    return !own.length || own.some((v) => !early(v.happened_on));
  });

  // What the bills charge for. A bill with no dates of care read from it falls back on the bill's own date.
  const itemized = new Set(of("service").map((c) => c.document_id));
  /** A health plan's claims list shows each charge as someone else's care, so it does not stand in for their bill. */
  const listed = (f: FinderFact) => of("care").some((c) => !!f.happened_on && c.document_id === f.document_id && c.date === f.happened_on && meets([named(f.provider)], namesIn(c)));
  const services = [
    ...of("service").map((c) => ({ names: namesIn(c), document_id: c.document_id, dated: { from: c.date, to: c.end_date, source: source(c), raise: true, scan: isScan(namesIn(c)) } })),
    ...facts
      .filter((f) => f.kind === "bill" && f.provider && !(f.document_id && itemized.has(f.document_id)) && !listed(f))
      .map((f) => ({ names: [named(f.provider)], document_id: f.document_id, dated: { from: f.happened_on, to: null, source: source(f), raise: f.counted, scan: isScan([named(f.provider)]) } })),
  ].filter((s) => s.names.length && !early(s.dated.to ?? s.dated.from));
  const books = joinBillingNames(ledgers(seen, services, charts), charts);
  const seenOn = [...new Set(seen.map((v) => v.happened_on as string))];
  const results = of("result");

  const bills = books.flatMap((l): MissingItem[] => {
    const dates = unmatched(l).visits.filter((d) => open(`bill|${providerKey(l.names[0])}|${d}`));
    if (!dates.length) return [];
    const why = dates.length === 1 ? `The records show a visit on ${day(dates[0])}, and no bill here covers it.` : `The records show ${dates.length} visits that no bill here covers: ${and(dates.map(day))}.`;
    const ask = `${dates.length === 1 ? "An itemized bill" : "Itemized bills"} for care on ${and(dates.map(written))}`;
    return [{ kind: "bill", title: `No bill from ${l.label}`, why, keys: dates.map((d) => `bill|${providerKey(l.names[0])}|${d}`), sources: sourcesOf(dates.flatMap((d) => l.visits.get(d) ?? [])), provider: nameOf(l), dates, ask }];
  });

  /** The surgeon's own bill for care that is written up in the hospital's chart. */
  const writtenByThem = (l: Ledger, s: Dated) => {
    const people = l.names.filter((n) => isPerson(n.name));
    // A procedure in their own chart counts, even when it was done at a surgery center.
    const own = new Set(charts.filter((c) => sameParty(l, { names: namesIn(c), places: placeOf(c) })).map((c) => c.document_id));
    if (visits.some((v) => v.happened_on && v.document_id && own.has(v.document_id) && within(v.happened_on, s))) return true;
    return seen.some((v) => within(v.happened_on as string, s) && charts.some((c) => c.document_id === v.document_id && meets(people, namesIn(c).filter((n) => isPerson(n.name)))));
  };
  const elsewhere = (l: Ledger, s: Dated) => {
    if (writtenByThem(l, s)) return true;
    // A surgery center's fee is covered by the procedure note of the clinic that also billed for that day.
    const noted = visits.filter((v) => v.happened_on && within(v.happened_on, s) && meets([named(v.provider)], l.names));
    const alsoBilled = (c: Clue) => books.some((b) => b !== l && sameParty(b, { names: namesIn(c), places: placeOf(c) }) && b.services.some((x) => within(s.from ?? "", x)));
    if (s.from && noted.some((v) => charts.some((c) => c.document_id === v.document_id && alsoBilled(c)))) return true;
    if (!l.names.some((n) => WRITTEN_ELSEWHERE.includes(n.specialty)) || !s.from) return false;
    return seenOn.some((d) => within(d, s, 1)) || results.some((r) => !r.date || within(r.date, s, NEAR_DAYS));
  };
  const unwritten = books.flatMap((l) => {
    if (l.names.some((n) => NO_VISIT_NOTE.includes(n.specialty))) return [];
    const lost = unmatched(l).services.filter((s) => s.raise && !elsewhere(l, s));
    return lost.length ? [{ l, lost }] : [];
  });
  const records = unwritten.flatMap(({ l, lost }): MissingItem[] => {
    const keyOf = (s: Dated) => `records|${providerKey(l.names[0])}|${s.from ?? ""}`;
    const left = [...new Map(lost.filter((s) => open(keyOf(s))).map((s) => [keyOf(s), s])).values()].sort((a, b) => (a.from ?? "").localeCompare(b.from ?? ""));
    if (!left.length) return [];
    const dates = left.flatMap((s) => s.from ?? []);
    const why = dates.length ? `There's a bill for care on ${and(dates.map(day))}, and no record here of ${dates.length > 1 ? "those visits" : "that visit"}.` : "There's a bill from them, and no record here of the visit.";
    const ask = `Records of ${dates.length ? `care on ${and(dates.map(written))}` : "the care that was billed"}, including visit notes`;
    return [{ kind: "records", title: `No records from ${l.label}`, why, keys: left.map(keyOf), sources: sourcesOf(lost.filter((s) => open(keyOf(s))).map((s) => s.source)), provider: nameOf(l), dates, ask }];
  });

  // Care and referrals that point to someone else.
  const parties: Named[][] = [...charts.map(namesIn), ...books.map((l) => l.names)];
  const active = (names: Named[], since: string | null) => {
    const l = books.find((b) => meets(b.names, names));
    if (!l || !since) return true;
    const dates = [...l.visits.keys(), ...l.services.map((s) => s.to ?? s.from ?? since)];
    return !dates.length || dates.some((d) => d >= since);
  };
  const near = (d: string, m: Mention) => within(d, { from: m.date, to: m.end_date }, NEAR_DAYS);
  const shows = (l: Ledger, m: Mention) => [...l.visits.keys()].some((d) => near(d, m)) || l.services.some((s) => !s.from || near(s.from, m) || within(m.date as string, s, NEAR_DAYS));
  const byName = (m: Mention, names: Named[]) => parties.some((p) => meets(p, names) && (m.as === "care" || active(p, m.date)));
  /** Someone the client first saw after the referral. The practice that wrote it is not its own follow-up. */
  const isNew = (p: Named[], m: Mention) => {
    const dates = books.filter((b) => meets(b.places.length ? b.places : b.names, p)).flatMap((l) => [...l.visits.keys(), ...l.services.flatMap((s) => s.from ?? [])]);
    if (charts.some((c) => c.document_id === m.document_id && meets(placeOf(c), p))) return false;
    return !m.date || !dates.length || dates.every((d) => d >= (m.date as string));
  };
  const byKind = (m: Mention, names: Named[]) => {
    const named = names.some((n) => nameWords(n.name).length);
    if (named && m.as === "care" && !m.date) return false;
    const kin = parties.filter((p) => p.some((x) => names.some((y) => sameSpecialty(x.specialty, y.specialty))));
    if (m.as === "referral") return kin.some((p) => active(p, m.date) && (!named || isNew(p, m)));
    return kin.some((p) => {
      const theirs = books.filter((b) => meets(b.places.length ? b.places : b.names, p));
      // Under another name it has to be the same day, or the same stretch of days.
      if (named) return theirs.some((l) => [...l.visits.keys(), ...l.services.flatMap((s) => s.from ?? [])].some((d) => within(d, { from: m.date, to: m.end_date })));
      return !m.date || !theirs.length || theirs.some((l) => shows(l, m));
    });
  };
  /** A dated visit at a provider we know, when their records and bills show other days and not this one. */
  const otherDay = (m: Mention, names: Named[]) => {
    const theirs = m.as === "care" && m.date && !names.some((n) => NO_VISIT_NOTE.includes(n.specialty)) ? books.filter((b) => meets(b.names, names)) : [];
    return theirs.length > 0 && !theirs.some((l) => shows(l, m));
  };
  const settled = (m: Mention): boolean => {
    const names = namesIn(m).length ? namesIn(m) : [named(m.specialty, m.specialty)];
    if (byName(m, names)) return !otherDay(m, names);
    if (byKind(m, names)) return true;
    // A doctor named with no practice, on the day of a visit that is here, worked where the client was seen.
    return m.as === "care" && !!m.date && names.every((n) => !n.specialty) && seenOn.includes(m.date);
  };
  /** A provider has one key, or one for each day when only some of their visits are missing. */
  const whoKey = (m: Mention) => {
    const names = namesIn(m).length ? namesIn(m) : [named(m.specialty, m.specialty)];
    return [`who|${providerKey(names[0])}`, ...(otherDay(m, names) ? [m.date] : [])].join("|");
  };
  /** "Dr. V" or "a new brace" names nobody the firm could ask for records. */
  const canAskFor = (m: Mention) => namesIn(m).some((n) => nameWords(n.name).length) || (!!(m.specialty || namesIn(m).some((n) => n.specialty)) && !NO_VISIT_NOTE.includes(m.specialty));
  const secondHand = visits
    .filter((v) => v.source === "ai" && v.provider && v.happened_on && v.document_id && !byWriter(v, allCharts))
    // A bill can show a visit. That one is already matched through its dates of care.
    .filter((v) => !services.some((s) => meets(s.names, [named(v.provider)])))
    .map((v): Mention => ({ as: "care", kind: "care", provider: v.provider, people: "", specialty: "", what: "", date: v.happened_on, end_date: null, document_id: v.document_id as string, filename: v.filename ?? "", page: v.page ?? 1, quote: v.quote }));
  const mentions = [...of("referral").map((c): Mention => ({ ...c, as: "referral" })), ...of("care").map((c): Mention => ({ ...c, as: "care" })), ...secondHand].filter((m) => canAskFor(m) && !early(m.end_date ?? m.date));
  const gaps = findGaps(seen, incidentDate);
  const gapOf = (m: Mention): Gap | undefined => (m.as === "care" && m.date ? gaps.find((g) => (m.end_date ?? (m.date as string)) > g.from && (m.date as string) < g.to) : undefined);
  const when = (m: Mention) => (m.end_date ? `between ${day(m.date as string)} and ${day(m.end_date)}` : `on ${day(m.date as string)}`);
  const others = groupMentions(mentions.filter((m) => !settled(m)), charts).flatMap((g): MissingItem[] => {
    const keys = [...new Set(g.mentions.map((m) => whoKey(m)))];
    if (keys.some((k) => !open(k))) return [];
    const sources = sourcesOf(g.mentions);
    const withName = g.mentions.find((m) => m.provider || m.people);
    const who = withName ? withName.provider || withName.people : g.mentions[0].specialty;
    const provider = withName && nameWords(who).length ? who.split(";")[0].trim() : "";
    const known = parties.some((p) => meets(p, g.names));
    const care = g.mentions.filter((m) => m.as === "care" && m.date);
    const dates = [...new Set((care.length ? care : g.mentions).flatMap((m) => [m.date ?? [], m.end_date ?? []].flat()))].sort();
    const spans = [...new Set(care.map((m) => (m.end_date ? `from ${written(m.date as string)} to ${written(m.end_date)}` : `on ${written(m.date as string)}`)))];
    const RECORDS = "Records and itemized bills for";
    const all = `${RECORDS} ${known && spans.length ? `care ${and(spans)}` : `all care${spans.length ? `, including care ${and(spans)}` : ""}`}`;
    const about = { keys, sources, provider, dates };
    const inGap = g.mentions.flatMap((m) => (gapOf(m) ? [{ m, gap: gapOf(m) as Gap }] : []))[0];
    if (inGap) return [{ kind: "gap", title: `No records from ${who}`, why: `Another record mentions care there ${when(inGap.m)}, during the ${inGap.gap.days}-day gap in care from ${day(inGap.gap.from)} to ${day(inGap.gap.to)}. Those records could explain the gap.`, ...about, ask: all }];
    if (g.mentions.every((m) => m.as === "referral")) return [{ kind: "referral", title: `Referral to ${who} with no follow-up`, why: "A record sends your client there, and nothing here shows a visit.", ...about, ask: `${RECORDS} any visits${dates.length ? ` after the referral on ${written(dates[0])}` : ""}. If there were none, a short note that says so` }];
    const dated = g.mentions.find((m) => m.as === "care" && m.date);
    const why = `Another record mentions care there${dated ? ` ${when(dated)}` : ""}, and ${known ? "their records here don't show that visit" : "none of their own records are here"}.`;
    return [{ kind: "provider", title: `No records from ${who}${known && dated ? ` for ${day(dated.date as string)}` : ""}`, why, ...about, ask: all }];
  });

  /** Whose own record a file is. */
  const writerOf = (documentId: string) => allCharts.find((c) => c.document_id === documentId)?.provider ?? "";

  // Tests with no result. An imaging bill with no report already covers its own scan.
  const scanBills = unwritten.flatMap(({ lost }) => lost.filter((s) => s.scan));
  const orders = Map.groupBy(of("test").filter((c) => c.what && !early(c.date)), (c) => testKey(c.what));
  const tests = [...orders].flatMap(([key, list]): MissingItem[] => {
    // Each order needs a result from that day or later, so a repeat scan is not closed by the first one.
    const first = list.flatMap((c) => c.date ?? []).sort()[0] ?? null;
    const keyOf = (c: Clue) => (c.date && c.date !== first ? `test|${key}|${c.date}` : `test|${key}`);
    const done = (c: Clue) => resultCovers(c.what, results.filter((r) => !r.date || !c.date || r.date >= c.date).map((r) => r.what)) || scanBills.some((s) => !s.from || !c.date || s.from >= c.date);
    const waiting = list.filter((c) => !done(c));
    const left = waiting.filter((c) => open(keyOf(c)));
    if (!left.length) return [];
    const on = left.flatMap((c) => c.date ?? []).sort()[0];
    const again = on && first && on > first && list.some(done);
    const why = `It was ordered${again ? " again" : ""}${on ? ` on ${day(on)}` : ""}, and no ${again ? "later report" : "report"} is here.`;
    const provider = left[0].provider ? nameOf(partyOf([named(left[0].provider)], allCharts, left[0].document_id)) : writerOf(left[0].document_id);
    return [{ kind: "result", title: `No result for ${left[0].what}`, why, keys: [...new Set(left.map(keyOf))], sources: sourcesOf(left), provider, dates: on ? [on] : [], ask: `The report for ${left[0].what}${on ? `, ordered on ${written(on)}` : ""}` }];
  });

  const pharmacy = [...of("fill"), ...of("service")].flatMap(namesIn).find((n) => n.specialty === "pharmacy")?.name ?? "";
  const fills = of("fill").map((c) => c.what);
  const drugs = Map.groupBy(of("prescription").filter((c) => drugKey(c.what) && !early(c.date)), (c) => drugKey(c.what));
  const unfilled = [...drugs].filter(([key]) => !fills.some((f) => drugIn(key, f)) && open(`drug|${key}`));
  const prescriptions: MissingItem[] = unfilled.length
    ? [{ kind: "prescription", title: `No pharmacy record for ${and(unfilled.map(([key]) => key))}`, why: `${unfilled.length > 1 ? "They were" : "It was"} prescribed, and nothing here shows the pharmacy filled ${unfilled.length > 1 ? "them" : "it"}.`, keys: unfilled.map(([key]) => `drug|${key}`), sources: sourcesOf(unfilled.flatMap(([, list]) => list)), provider: pharmacy, dates: [], ask: `A list of prescriptions filled, including ${and(unfilled.map(([key]) => key))}` }]
    : [];

  const aboutFile = (documentId: string): About => ({ provider: writerOf(documentId), dates: [...new Set(visits.flatMap((v) => (v.document_id === documentId && v.happened_on ? [v.happened_on] : [])))].sort() });
  const pages = missingPages(clues, charts, pageCounts, aboutFile).flatMap((p) => (p.keys.every((k) => !open(k)) ? [] : [p]));
  return [...bills, ...records, ...others, ...tests, ...prescriptions, ...pages].sort((a, b) => MISSING_KINDS.indexOf(a.kind) - MISSING_KINDS.indexOf(b.kind));
}

/** The text saved with an answer, so the export still reads right once the gap has closed. */
export const missingLabel = (i: Pick<MissingItem, "title" | "why">) => `${i.title}. ${i.why}`;
