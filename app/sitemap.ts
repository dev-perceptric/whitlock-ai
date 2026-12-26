import type { MetadataRoute } from "next";
import { guidePath, GUIDES_PATH, liveGuides } from "@/lib/guides";
import { INDUSTRIES_PATH, INDUSTRY_ITEMS, industryPath } from "@/lib/industries";
import { PLATFORM_ITEMS, platformPath } from "@/lib/platform";
import { AREA_ITEMS, AREAS_PATH, areaPath } from "@/lib/practice-areas";
import { onSite } from "@/lib/site";
import { TEAM_ITEMS, teamPath } from "@/lib/teams";
import { casePath, USE_ITEMS, USES_PATH } from "@/lib/use-cases";

// The address comes from the server's settings, which aren't there during a build.
export const dynamic = "force-dynamic";

/** The public pages, for search engines. */
export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/platform", ...PLATFORM_ITEMS.map((i) => platformPath(i.slug)), AREAS_PATH, ...AREA_ITEMS.map((i) => areaPath(i.slug)), USES_PATH, ...USE_ITEMS.map((i) => casePath(i.slug)), ...TEAM_ITEMS.map((t) => teamPath(t.slug)), INDUSTRIES_PATH, ...INDUSTRY_ITEMS.map((i) => industryPath(i.slug)), GUIDES_PATH, ...liveGuides().map((g) => guidePath(g.slug)), "/pricing", "/contact", "/trust", "/terms", "/privacy"].map((path) => ({ url: onSite(path) }));
}
