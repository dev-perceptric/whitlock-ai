// The practice-area pages in one place: the menu, the footer, the homepage's workflow list and the sitemap all read this list.
import type { PracticeArea } from "./templates";

export type AreaSlug = "personal-injury" | "litigation" | "corporate" | "real-estate" | "employment";

export type AreaItem = { slug: AreaSlug; name: string; /** Whose workflows the page lists. */ area: PracticeArea; line: string };

export const AREAS_PATH = "/practice-areas";

export const AREA_ITEMS: AreaItem[] = [
  { slug: "personal-injury", name: "Personal Injury", area: "Personal injury", line: "Organize medical records, total bills and draft demand letters. Sample records only at present." },
  { slug: "litigation", name: "Litigation", area: "Litigation", line: "Summarize depositions, build chronologies and draft discovery responses." },
  { slug: "corporate", name: "Corporate", area: "Corporate", line: "Review agreements, conduct due diligence and manage closings." },
  { slug: "real-estate", name: "Real Estate", area: "Real estate", line: "Abstract leases, compare portfolios and track key dates." },
  { slug: "employment", name: "Employment", area: "Employment", line: "Review agreements, severance offers and workplace policies." },
];

export const areaPath = (slug: AreaSlug) => `${AREAS_PATH}/${slug}`;

export const areaItem = (slug: string) => AREA_ITEMS.find((i) => i.slug === slug);
