// The practice-area pages in one place: the menu, the footer, the homepage's workflow list and the sitemap all read this list.
import type { PracticeArea } from "./templates";

export type AreaSlug = "personal-injury" | "litigation" | "corporate" | "real-estate" | "employment";

export type AreaItem = { slug: AreaSlug; name: string; /** Whose workflows the page lists. */ area: PracticeArea; line: string };

export const AREAS_PATH = "/practice-areas";

export const AREA_ITEMS: AreaItem[] = [
  { slug: "personal-injury", name: "Personal Injury", area: "Personal injury", line: "Turn records and bills into a timeline and a demand letter. Please use made-up records for now." },
  { slug: "litigation", name: "Litigation", area: "Litigation", line: "Summarize depositions, build a chronology and draft discovery responses." },
  { slug: "corporate", name: "Corporate", area: "Corporate", line: "Review NDAs and purchase agreements, and compare drafts clause by clause." },
  { slug: "real-estate", name: "Real Estate", area: "Real estate", line: "Pull key terms and renewal dates out of your leases." },
  { slug: "employment", name: "Employment", area: "Employment", line: "Check agreements, severance offers and handbook policies." },
];

export const areaPath = (slug: AreaSlug) => `${AREAS_PATH}/${slug}`;

export const areaItem = (slug: string) => AREA_ITEMS.find((i) => i.slug === slug);
