import { sameProvider } from "./care-names";
import type { MissingItem, MissingKind } from "./missing-records";

// What a records request asks for, and how each part of it stands. Fixed rules, with no server
// code, so the browser and the tests can use them too.

export const REQUEST_STATUSES = ["draft", "sent", "part", "received", "refused"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
export const REQUEST_LABEL: Record<RequestStatus, string> = { draft: "Draft", sent: "Sent", part: "Part received", received: "Received", refused: "Refused" };

/** open: nothing yet. part: some of it came. in: it came. dropped: someone settled it as not needed. */
export type ItemState = "open" | "part" | "in" | "dropped";
export type RequestItem = {
  kind: MissingKind;
  /** The keys of the missing line it came from. */
  keys: string[];
  title: string;
  ask: string;
  dates: string[];
  /** The provider as the records name them. The letter can be sent under another name. */
  provider: string;
  state: ItemState;
  /** What is still to come when only part of it did. */
  left: string;
  /** True when a person said it came, so the file no longer decides. */
  byHand: boolean;
};

export const newItem = (m: MissingItem): RequestItem => ({ kind: m.kind, keys: m.keys, title: m.title, ask: m.ask, dates: m.dates, provider: m.provider, state: "open", left: "", byHand: false });

/** One group per provider, in the order of the list. A line that names nobody stands alone. */
export function groupLines<T extends Pick<MissingItem, "provider">>(lines: T[]): { provider: string; lines: T[] }[] {
  return lines.reduce<{ provider: string; lines: T[] }[]>((groups, line) => {
    const mine = line.provider ? groups.find((g) => g.provider && sameProvider(g.provider, line.provider)) : undefined;
    if (!mine) return [...groups, { provider: line.provider, lines: [line] }];
    mine.lines.push(line);
    return groups;
  }, []);
}

export type LetterTo<T> = { provider: string; address: string; lines: T[] };
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** Joins letters that ended up with the same name typed on them, so nobody gets two. */
export function joinLetters<T>(letters: LetterTo<T>[]): LetterTo<T>[] {
  return letters.reduce<LetterTo<T>[]>((all, l) => {
    const mine = all.find((x) => x.provider.trim() && sameName(x.provider, l.provider));
    if (!mine) return [...all, l];
    return all.map((x) => (x === mine ? { ...x, address: x.address || l.address, lines: [...x.lines, ...l.lines] } : x));
  }, []);
}

/** These lines ask for everything a provider has, so a reply can open a narrower line in their place. */
const WHOLE_CARE: MissingKind[] = ["provider", "gap", "referral"];
const ANY_CARE: MissingKind[] = [...WHOLE_CARE, "records", "bill"];
const NEAR_MS = 3 * 86_400_000;

/** True when a line is what remains of an item, even though its key is new. */
function remainsOf(item: RequestItem, provider: string, m: MissingItem): boolean {
  if (!sameProvider(item.provider || provider, m.provider)) return false;
  if (!WHOLE_CARE.includes(item.kind)) return ["bill", "records"].includes(item.kind) && m.kind === item.kind && m.dates.some((d) => item.dates.includes(d));
  if (!ANY_CARE.includes(m.kind)) return false;
  if (!item.dates.length || !m.dates.length) return true;
  const first = Date.parse(item.dates[0]) - NEAR_MS;
  const last = item.kind === "referral" ? Infinity : Date.parse(item.dates[item.dates.length - 1]) + NEAR_MS;
  return m.dates.some((d) => Date.parse(d) >= first && Date.parse(d) <= last);
}

/** True when an item already asks for what a missing line needs. */
export const asksFor = (item: RequestItem, provider: string, m: MissingItem): boolean => m.keys.some((k) => item.keys.includes(k)) || remainsOf(item, provider, m);
type Asking = { provider: string; status: RequestStatus; items: RequestItem[] };
/** The request that already covers a missing line, if one is written or waiting for an answer. */
export const requestFor = <R extends Asking>(requests: R[], m: MissingItem): R | undefined =>
  requests.find((r) => ["draft", "sent", "part"].includes(r.status) && r.items.some((i) => waiting(i) && asksFor(i, r.provider, m)));
/** True while something is still to come. */
export const waiting = (item: Pick<RequestItem, "state">): boolean => item.state === "open" || item.state === "part";

type Due = { status: RequestStatus; items: RequestItem[]; days_left: number | null };
/** True while a sent letter still has an answer to come. */
export const isWaiting = (r: Due): boolean => (r.status === "sent" || r.status === "part") && r.items.some(waiting);
export const isLate = (r: Due): boolean => isWaiting(r) && (r.days_left ?? 0) < 0;

export type FileNow = {
  /** Lines still on the "What's missing" list. */
  missing: MissingItem[];
  /** Keys settled as not needed, and keys a file was picked for. */
  notNeeded: ReadonlySet<string>;
  covered: ReadonlySet<string>;
  /** True when a file was added after the request was made. With none, a closed gap is not a reply. */
  fresh: boolean;
};

/** How one item stands, given what the file holds now. "all" is every item of the same request. */
export function itemNow(item: RequestItem, provider: string, all: RequestItem[], file: FileNow): RequestItem {
  if (item.byHand) return item;
  const keys = item.keys.filter((k) => !file.notNeeded.has(k));
  if (!keys.length) return { ...item, state: "dropped", left: "" };
  const listed = file.missing.filter((m) => m.keys.some((k) => keys.includes(k)));
  if (item.state === "in" && !listed.length) return item;
  const still = keys.filter((k) => listed.some((m) => m.keys.includes(k)) || (!file.fresh && !file.covered.has(k)));
  if (still.length === keys.length) return { ...item, state: "open", left: "" };
  if (still.length) return { ...item, state: "part", left: listed.map((m) => m.ask).join("; ") };
  const asked = new Set(all.flatMap((i) => i.keys));
  const rest = file.missing.filter((m) => !m.keys.some((k) => asked.has(k)) && remainsOf(item, provider, m));
  if (!rest.length) return { ...item, state: "in", left: "" };
  return WHOLE_CARE.includes(item.kind) ? { ...item, state: "part", left: rest.map((m) => m.ask).join("; ") } : { ...item, state: "open", left: "" };
}

/** The status that fits the items. A draft stays one until a person sends it, and "refused" until everything is in. */
export function statusNow(status: RequestStatus, items: RequestItem[]): RequestStatus {
  const wanted = items.filter((i) => i.state !== "dropped");
  if (status === "draft" || !wanted.length) return status;
  if (wanted.every((i) => i.state === "in")) return "received";
  if (status === "refused") return status;
  return wanted.some((i) => i.state !== "open") ? "part" : "sent";
}
