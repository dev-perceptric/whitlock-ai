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
  { slug: "nda-review", name: "NDA Review", line: "Key terms, risks and wording to send back", area: "corporate", workflow: "NDA review" },
  { slug: "purchase-agreement-review", name: "Purchase Agreement Review", line: "The deal in one table, then the buyer’s issues", area: "corporate", workflow: "Purchase agreement summary" },
  { slug: "change-of-control-review", name: "Change-of-Control Review", line: "Which contracts need consent before closing", area: "corporate", workflow: "Change of control check" },
  { slug: "diligence-issues-lists", name: "Diligence Issues Lists", line: "A data room, sorted by risk", area: "corporate", workflow: "Due diligence issues list" },
  { slug: "deposition-digests", name: "Deposition Digests", line: "Testimony by topic, with page and line", area: "litigation", workflow: "Deposition summary" },
  { slug: "case-chronologies", name: "Case Chronologies", line: "Every dated event, and where files disagree", area: "litigation", workflow: "Chronology from documents" },
  { slug: "discovery-responses", name: "Discovery Responses & Objections", line: "A first draft for each request", area: "litigation", workflow: "Discovery request responses" },
  { slug: "lease-abstracts", name: "Lease Abstracts", line: "A long lease on one page", area: "real-estate", workflow: "Lease abstract" },
  { slug: "employment-agreement-review", name: "Employment Agreement Review", line: "Terms to question, by state", area: "employment", workflow: "Employment agreement check" },
  { slug: "severance-review", name: "Severance Review", line: "Red flags, and a polite reply", area: "employment", workflow: "Severance agreement review" },
];

export const casePath = (slug: UseSlug) => `${USES_PATH}/${slug}`;

export const caseItem = (slug: string) => USE_ITEMS.find((i) => i.slug === slug);

/** The page about a workflow, when it has one. */
export const caseOf = (workflow: string) => USE_ITEMS.find((i) => i.workflow === workflow);
