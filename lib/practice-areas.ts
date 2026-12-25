// The practice-area pages in one place: the menu, the footer, the homepage's workflow list and the sitemap all read this list.
import type { FigureName } from "./hairline/figures";
import type { PracticeArea } from "./templates";

export type AreaSlug = "personal-injury" | "litigation" | "corporate" | "real-estate" | "employment";

export type AreaItem = { slug: AreaSlug; name: string; /** The same area in the app’s own workflow list. */ area: PracticeArea; line: string; figure: FigureName };

export const AREAS_PATH = "/practice-areas";

export const AREA_ITEMS: AreaItem[] = [
  { slug: "personal-injury", name: "Personal Injury", area: "Personal injury", line: "Organize records, add up bills and draft demand letters. Sample records only at present.", figure: "pulse" },
  { slug: "litigation", name: "Litigation", area: "Litigation", line: "Build chronologies, summarize depositions and draft discovery responses.", figure: "gavel" },
  { slug: "corporate", name: "Corporate", area: "Corporate", line: "Review contracts, run due diligence and manage closings.", figure: "puzzle" },
  { slug: "real-estate", name: "Real Estate", area: "Real estate", line: "Summarize leases, compare portfolios and track key dates.", figure: "house" },
  { slug: "employment", name: "Employment", area: "Employment", line: "Review agreements, respond to severance offers and check handbooks.", figure: "badge" },
];

export const areaPath = (slug: AreaSlug) => `${AREAS_PATH}/${slug}`;

export const areaItem = (slug: string) => AREA_ITEMS.find((i) => i.slug === slug);
