// Key dates come from four places. These rules put them in one list. Safe to import in the browser.

export type DeadlineKind = "court" | "records" | "contract" | "email";
type Due = { kind: DeadlineKind; days_left: number; done: boolean };

const SOON_DAYS = 30;
/** Days left at which a date turns amber, and red. A filing deadline needs months of work, so it turns early. */
const AMBER: Record<DeadlineKind, number> = { court: 179, records: 7, contract: SOON_DAYS, email: SOON_DAYS };
const COURT_RED = 89;

export function deadlineTone({ kind, days_left: left, done }: Due): "green" | "red" | "amber" | "" {
  if (done) return "green";
  if (left < 0 || (kind === "court" && left <= COURT_RED)) return "red";
  return left <= AMBER[kind] ? "amber" : "";
}

/** "In 12 days", "Today", "3 days late" */
export function whenText(left: number): string {
  if (left === 0) return "Today";
  const days = `${Math.abs(left)} ${Math.abs(left) === 1 ? "day" : "days"}`;
  return left < 0 ? `${days} late` : `In ${days}`;
}

/** Late, soon, later and done, each with the soonest first. Groups with nothing in them are left out. */
export function deadlineGroups<T extends Due>(lines: T[]): { label: string; items: T[] }[] {
  const sorted = [...lines].sort((a, b) => a.days_left - b.days_left);
  const open = sorted.filter((l) => !l.done);
  return [
    { label: "Late", items: open.filter((l) => l.days_left < 0) },
    { label: "Next 30 days", items: open.filter((l) => l.days_left >= 0 && l.days_left <= SOON_DAYS) },
    { label: "Later", items: open.filter((l) => l.days_left > SOON_DAYS) },
    { label: "Done", items: sorted.filter((l) => l.done) },
  ].filter((g) => g.items.length > 0);
}
