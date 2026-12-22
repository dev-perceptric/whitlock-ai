// How the audit log and My activity show what happened: an area with its own icon, plain words, and one heading per day.

export const ACTIVITY_AREAS = {
  file: "Files",
  chat: "Chat",
  draft: "Drafts and redlines",
  review: "Review tables",
  workflow: "Workflows",
  playbook: "Playbooks and clauses",
  matter: "Matters",
  injury: "Injury cases",
  vault: "Vaults and Spaces",
  people: "People and sign-in",
  settings: "Firm settings",
  dates: "Key dates",
  apps: "Connections",
  export: "Exports",
  other: "Other",
} as const;
export type ActivityArea = keyof typeof ACTIVITY_AREAS;

const AREA_OF: Record<string, ActivityArea> = {
  document: "file",
  folder: "file",
  upload: "file",
  sample: "file",
  changes: "file",
  chat: "chat",
  plan: "chat",
  question: "chat",
  word: "draft",
  outlook: "draft",
  draft: "draft",
  redline: "draft",
  document_set: "draft",
  review: "review",
  citations: "review",
  market: "review",
  workflow: "workflow",
  playbook: "playbook",
  clause: "playbook",
  form: "playbook",
  prompt: "playbook",
  columns: "playbook",
  matter: "matter",
  docket: "matter",
  checklist: "matter",
  wall: "matter",
  injury: "injury",
  records: "injury",
  request: "injury",
  demand: "injury",
  facts: "injury",
  vault: "vault",
  space: "vault",
  guest: "vault",
  user: "people",
  member: "people",
  firm: "settings",
  sso: "settings",
  billing: "settings",
  ai_key: "settings",
  retention: "settings",
  date: "dates",
  term: "dates",
  terms: "dates",
  watch: "dates",
  calendar: "dates",
  connector: "apps",
  app: "apps",
  apps: "apps",
  dms: "apps",
  export: "export",
};

const WORDS: Record<string, string> = { ai: "AI", sso: "single sign-on", scim: "SCIM", saml: "SAML", zdr: "zero data retention", dms: "document system", ocr: "scan read", zip: "ZIP made" };

export const activityArea = (action: string): ActivityArea => AREA_OF[action.split(".")[0]] ?? "other";

/** "document.renamed" -> "Document renamed". */
export function plainAction(action: string): string {
  const words = action
    .split(".")
    .flatMap((part) => part.split("_"))
    .map((w) => WORDS[w] ?? w)
    .join(" ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

// A whole uuid and nothing else. Matches "bc56dec7-b850-4904-8e82-487896897496"; rejects "lease.pdf".
// https://regex101.com/?regex=%5E%5B0-9a-f%5D%7B8%7D%28-%5B0-9a-f%5D%7B4%7D%29%7B3%7D-%5B0-9a-f%5D%7B12%7D%24&flags=i&testString=bc56dec7-b850-4904-8e82-487896897496
const ONLY_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** What an action was done to, or "" when all that was kept is an id. */
export const plainTarget = (target: string): string => (ONLY_ID.test(target) ? "" : target);

const DAY_MS = 86_400_000;
const isoDay = (d: Date) => d.toISOString().slice(0, "yyyy-mm-dd".length);

function dayLabel(d: Date, now: Date): string {
  if (isoDay(d) === isoDay(now)) return "Today";
  if (isoDay(d) === isoDay(new Date(now.getTime() - DAY_MS))) return "Yesterday";
  const year = d.getUTCFullYear() === now.getUTCFullYear() ? undefined : "numeric";
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year, timeZone: "UTC" });
}

/** Put events under one heading per day, keeping their order. */
export function byDay<T extends { created_at: Date }>(events: T[], now = new Date()): { label: string; items: T[] }[] {
  const days: { day: string; label: string; items: T[] }[] = [];
  for (const e of events) {
    const day = isoDay(e.created_at);
    const last = days.at(-1);
    if (last?.day === day) last.items.push(e);
    else days.push({ day, label: dayLabel(e.created_at, now), items: [e] });
  }
  return days.map(({ label, items }) => ({ label, items }));
}
