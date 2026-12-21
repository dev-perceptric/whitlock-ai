// Matter status labels, shared by server pages and browser components.
export const STATUS_LABELS: Record<string, string> = {
  intake: "Intake",
  records: "Gathering records",
  drafting: "Drafting demand",
  sent: "Demand sent",
  settled: "Settled",
  closed: "Closed",
};

export function statusLabel(s: string): string {
  return STATUS_LABELS[s] ?? s;
}
