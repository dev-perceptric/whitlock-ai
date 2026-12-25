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
  { slug: "nda-review", name: "NDA Review", line: "Key terms, risks and suggested edits", area: "corporate", workflow: "NDA review" },
  { slug: "purchase-agreement-review", name: "Purchase Agreement Review", line: "Deal terms and principal buyer issues", area: "corporate", workflow: "Purchase agreement summary" },
  { slug: "change-of-control-review", name: "Change-of-Control Review", line: "Contracts that require consent before closing", area: "corporate", workflow: "Change of control check" },
  { slug: "diligence-issues-lists", name: "Diligence Issues Lists", line: "Data room findings, ranked by risk", area: "corporate", workflow: "Due diligence issues list" },
  { slug: "deposition-digests", name: "Deposition Digests", line: "Testimony by topic, with page and line references", area: "litigation", workflow: "Deposition summary" },
  { slug: "case-chronologies", name: "Case Chronologies", line: "Dated events and conflicting evidence", area: "litigation", workflow: "Chronology from documents" },
  { slug: "discovery-responses", name: "Discovery Responses & Objections", line: "A draft response to each request", area: "litigation", workflow: "Discovery request responses" },
  { slug: "lease-abstracts", name: "Lease Abstracts", line: "Key lease terms with section references", area: "real-estate", workflow: "Lease abstract" },
  { slug: "employment-agreement-review", name: "Employment Agreement Review", line: "Key terms and enforceability by state", area: "employment", workflow: "Employment agreement check" },
  { slug: "severance-review", name: "Severance Review", line: "Principal concerns and a draft reply", area: "employment", workflow: "Severance agreement review" },
];

export const casePath = (slug: UseSlug) => `${USES_PATH}/${slug}`;

export const caseItem = (slug: string) => USE_ITEMS.find((i) => i.slug === slug);

/** The page about a workflow, when it has one. */
export const caseOf = (workflow: string) => USE_ITEMS.find((i) => i.workflow === workflow);
