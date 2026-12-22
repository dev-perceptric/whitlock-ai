import { orgKey } from "./fact-text";

// Specials (medical bills), gaps in care and possible duplicate bills, worked out from an injury
// case's facts. No server code here, so pages, letters and the browser all get the same numbers.

export type MathFact = {
  id: string;
  kind: "event" | "visit" | "injury" | "bill";
  provider: string;
  amount: string | null;
  happened_on: string | null;
  counted: boolean;
  document_id: string | null;
  duplicate_ok?: boolean;
};
export type ProviderTotal = { provider: string; total: number; count: number; first: string | null; last: string | null };
export type Gap = { from: string; to: string; days: number };

/** Adjusters often use a stretch longer than this to argue an injury had healed. */
export const GAP_DAYS = 30;
const CENTS = 100;
const DAY_MS = 86_400_000;
const NO_PROVIDER = "Provider not named";

const cents = (f: MathFact) => Math.round(Number(f.amount ?? 0) * CENTS);
const countedBills = <T extends MathFact>(facts: T[]) => facts.filter((f) => f.kind === "bill" && f.counted && f.amount !== null);

function groupBy<T>(items: T[], key: (item: T) => string): T[][] {
  const groups = new Map<string, T[]>();
  items.forEach((i) => groups.set(key(i), [...(groups.get(key(i)) ?? []), i]));
  return [...groups.values()];
}

/** The total of every bill that counts, in dollars. Added in whole cents, so nothing is lost to rounding. */
export function specialsTotal(facts: MathFact[]): number {
  return countedBills(facts).reduce((sum, f) => sum + cents(f), 0) / CENTS;
}

/** One line per provider, largest total first. */
export function specialsByProvider(facts: MathFact[]): ProviderTotal[] {
  return groupBy(countedBills(facts), (f) => orgKey(f.provider) || f.provider.toLowerCase())
    .map((bills) => {
      const dates = bills.flatMap((b) => (b.happened_on ? [b.happened_on] : [])).sort();
      return { provider: bills[0].provider || NO_PROVIDER, total: specialsTotal(bills), count: bills.length, first: dates[0] ?? null, last: dates[dates.length - 1] ?? null };
    })
    .sort((a, b) => b.total - a.total);
}

/** Stretches longer than GAP_DAYS with no care, starting from the day of the incident. */
export function findGaps(facts: MathFact[], incidentDate: string | null): Gap[] {
  const care = facts.flatMap((f) => ((f.kind === "visit" || f.kind === "injury") && f.happened_on ? [f.happened_on] : []));
  if (!care.length) return [];
  const dates = [...new Set(incidentDate ? [incidentDate, ...care.filter((d) => d > incidentDate)] : care)].sort();
  return dates.slice(1).flatMap((to, i) => {
    const days = Math.round((Date.parse(to) - Date.parse(dates[i])) / DAY_MS);
    return days > GAP_DAYS ? [{ from: dates[i], to, days }] : [];
  });
}

/** Counted bills from one provider with the same date and amount. They may be one charge listed twice. */
export function possibleDuplicates(facts: MathFact[]): string[][] {
  return groupBy(countedBills(facts), (f) => [orgKey(f.provider) || f.provider.toLowerCase(), f.happened_on ?? "", cents(f)].join("|"))
    .filter((group) => group.length > 1 && group.some((f) => !f.duplicate_ok))
    .map((group) => group.map((f) => f.id));
}
