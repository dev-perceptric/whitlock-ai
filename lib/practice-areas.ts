// The practice-area pages in one place: the menu, the footer, the homepage's workflow list and the sitemap all read this list.
import type { PracticeArea } from "./templates";

export type AreaSlug = "personal-injury" | "litigation" | "corporate" | "real-estate" | "employment";

export type AreaItem = { slug: AreaSlug; name: string; /** Whose workflows the page lists. */ area: PracticeArea };

export const AREA_ITEMS: AreaItem[] = [
  { slug: "personal-injury", name: "Personal Injury", area: "Personal injury" },
  { slug: "litigation", name: "Litigation", area: "Litigation" },
  { slug: "corporate", name: "Corporate", area: "Corporate" },
  { slug: "real-estate", name: "Real Estate", area: "Real estate" },
  { slug: "employment", name: "Employment", area: "Employment" },
];

export const areaPath = (slug: AreaSlug) => `/practice-areas/${slug}`;

export const areaItem = (slug: string) => AREA_ITEMS.find((i) => i.slug === slug);
