// The use-case pages in one place: the menu, the footer, the practice-area pages and the sitemap all read this list.
import type { AreaSlug } from "./practice-areas";

export type UseSlug =
  | "nda-review"
  | "purchase-agreement-review"
  | "change-of-control-review"
  | "diligence-issues-lists"
  | "deposition-digests"
  | "case-chronologies"
  | "discovery-responses"
  | "lease-abstracts"
  | "employment-agreement-review"
  | "severance-review";

export type UseItem = { slug: UseSlug; name: string; line: string; area: AreaSlug; /** The ready-made workflow behind the page. */ workflow: string };

export const USES_PATH = "/use-cases";

export const USE_ITEMS: UseItem[] = [
  { slug: "nda-review", name: "NDA Review", line: "Find the risks and suggest edits", area: "corporate", workflow: "NDA review" },
  { slug: "purchase-agreement-review", name: "Purchase Agreement Review", line: "Summarize the deal and key issues", area: "corporate", workflow: "Purchase agreement summary" },
  { slug: "change-of-control-review", name: "Change-of-Control Review", line: "See which contracts need consent", area: "corporate", workflow: "Change of control check" },
  { slug: "diligence-issues-lists", name: "Due Diligence", line: "Rank data room issues by risk", area: "corporate", workflow: "Due diligence issues list" },
  { slug: "deposition-digests", name: "Deposition Summaries", line: "List the key admissions", area: "litigation", workflow: "Deposition summary" },
  { slug: "case-chronologies", name: "Case Chronologies", line: "Put the events in one timeline", area: "litigation", workflow: "Chronology from documents" },
  { slug: "discovery-responses", name: "Discovery Responses", line: "Draft a response to each request", area: "litigation", workflow: "Discovery request responses" },
  { slug: "lease-abstracts", name: "Lease Abstracts", line: "Summarize a lease on one page", area: "real-estate", workflow: "Lease abstract" },
  { slug: "employment-agreement-review", name: "Employment Agreements", line: "Check the terms by state", area: "employment", workflow: "Employment agreement check" },
  { slug: "severance-review", name: "Severance Review", line: "List concerns and draft the reply", area: "employment", workflow: "Severance agreement review" },
];

export const casePath = (slug: UseSlug) => `${USES_PATH}/${slug}`;

export const caseItem = (slug: string) => USE_ITEMS.find((i) => i.slug === slug);
