import { dollarsAndCents } from "./money";

// The parts of a demand letter that both the server and the browser use: its shape, how
// citations are numbered, and the check before it goes out.

/** A copy of what a citation points to, so it still reads right after the file is read again. */
export type DemandSource = { documentId: string; filename: string; version: number; page: number | null; quote: string };
export type SectionStatus = "empty" | "draft" | "approved";
export type DemandSection = {
  id: string;
  key: string;
  title: string;
  position: number;
  body: string;
  /** What each [n] in the body points to: [1] is the first. */
  sources: DemandSource[];
  status: SectionStatus;
  /** Goes up with every change, so two people cannot overwrite each other. */
  revision: number;
  canUndo: boolean;
};
export const TONES = ["standard", "persuasive", "concise"] as const;
export type Tone = (typeof TONES)[number];

// A citation mark. Matches "[3]"; rejects "[CONFIRM: wages]".
// https://regex101.com/?flavor=javascript&regex=%5C%5B%28%5Cd%2B%29%5C%5D&flags=g&testString=Seen%20%5B3%5D%20and%20%5BCONFIRM%3A%20wages%5D
export const CITE_RE = /\[(\d+)\]/g;
// A dollar amount in a letter. Matches "$1,250.00" and "$85"; rejects "1,250".
// https://regex101.com/?flavor=javascript&regex=%5C%24%28%5Cd%5B%5Cd%2C%5D%2A%28%3F%3A%5C.%5Cd%7B2%7D%29%3F%29&flags=g&testString=Total%20%241%2C250.00%20and%20%2485%2C%20not%201%2C250
const DOLLARS_RE = /\$(\d[\d,]*(?:\.\d{2})?)/g;
const CONFIRM = "[CONFIRM";

/** Number citations 1, 2, 3 in order of first use, and keep only the sources the text cites. Unknown numbers are removed. */
export function renumber(body: string, all: DemandSource[]): { text: string; sources: DemandSource[] } {
  const used: number[] = [];
  const text = body.replace(CITE_RE, (_, n: string) => {
    const at = Number(n) - 1;
    if (!all[at]) return "";
    if (!used.includes(at)) used.push(at);
    return `[${used.indexOf(at) + 1}]`;
  });
  return { text, sources: used.map((at) => all[at]) };
}

/** How many cited files have a newer version, or are gone. `versions` holds each file's current version. */
export function changedFiles(sections: DemandSection[], versions: Record<string, number>): number {
  const changed = sections.flatMap((s) => s.sources).filter((s) => versions[s.documentId] !== s.version);
  return new Set(changed.map((s) => s.documentId)).size;
}

const states = (body: string, amount: number) => [...body.matchAll(DOLLARS_RE)].some((m) => Number(m[1].replaceAll(",", "")) === amount);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export type CheckInput = {
  amount: number | null;
  policyLimit: number | null;
  /** The total of the bills that count now. */
  specialsTotal: number;
  /** Facts still marked "Check this". */
  unchecked: number;
  changedFiles: number;
};
export type DemandCheck = { ok: boolean; text: string };

/** What to look at before the letter goes out. These are reminders: nothing here blocks a download. */
export function demandChecks(sections: DemandSection[], o: CheckInput): DemandCheck[] {
  const written = sections.filter((s) => s.body.trim());
  const names = (list: DemandSection[]) => list.map((s) => s.title).join(", ");
  const empty = sections.filter((s) => !s.body.trim());
  const notes = written.reduce((n, s) => n + s.body.split(CONFIRM).length - 1, 0);
  // The closing demand states an amount rather than facts, so it needs no citation.
  const uncited = written.filter((s) => s.key !== "demand" && !s.sources.length);
  const waiting = written.filter((s) => s.status !== "approved");
  const closing = written.find((s) => s.key === "demand");
  const specials = written.find((s) => s.key === "specials");
  const { amount, policyLimit } = o;
  const over = amount !== null && policyLimit !== null && amount > policyLimit;
  const oldAmount = amount !== null && closing && !states(closing.body, amount);
  const oldTotal = specials && o.specialsTotal > 0 && !states(specials.body, o.specialsTotal);
  return [
    { ok: amount !== null, text: amount === null ? "Set the amount you're asking for." : `The amount is ${dollarsAndCents(amount)}.` },
    ...(over ? [{ ok: false, text: `The amount is above the policy limit of ${dollarsAndCents(policyLimit)}. Please make sure that's what you intend.` }] : []),
    ...(oldAmount ? [{ ok: false, text: `The ${closing.title} section doesn't state the current amount, ${dollarsAndCents(amount)}.` }] : []),
    { ok: !empty.length, text: empty.length ? `Still to write: ${names(empty)}.` : "Every section is written." },
    ...(oldTotal ? [{ ok: false, text: `The ${specials.title} section doesn't state the current total, ${dollarsAndCents(o.specialsTotal)}. The bills may have changed since it was drafted.` }] : []),
    { ok: !notes, text: notes ? `${plural(notes, "[CONFIRM] note is", "[CONFIRM] notes are")} still in the letter.` : "No [CONFIRM] notes are left." },
    { ok: !uncited.length, text: uncited.length ? `${names(uncited)}: no citations yet.` : "Every section cites the records." },
    ...(o.changedFiles ? [{ ok: false, text: `${plural(o.changedFiles, "cited file has", "cited files have")} changed or been removed since the letter was drafted.` }] : []),
    { ok: !o.unchecked, text: o.unchecked ? `${plural(o.unchecked, "fact in the records is", "facts in the records are")} still marked "Check this."` : "Every fact in the records is checked." },
    { ok: !waiting.length, text: waiting.length ? `Waiting for approval: ${names(waiting)}.` : "Every section is approved." },
  ];
}
