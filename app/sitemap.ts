import type { MetadataRoute } from "next";
import { PLATFORM_ITEMS, platformPath } from "@/lib/platform";
import { AREA_ITEMS, AREAS_PATH, areaPath } from "@/lib/practice-areas";
import { onSite } from "@/lib/site";

// The address comes from the server's settings, which aren't there during a build.
export const dynamic = "force-dynamic";

/** The public pages, for search engines. */
export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/platform", ...PLATFORM_ITEMS.map((i) => platformPath(i.slug)), AREAS_PATH, ...AREA_ITEMS.map((i) => areaPath(i.slug)), "/pricing", "/trust", "/terms", "/privacy"].map((path) => ({ url: onSite(path) }));
}
