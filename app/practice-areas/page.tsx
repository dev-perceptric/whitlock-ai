import type { Metadata } from "next";
import { DemoPicker } from "@/components/demo/AppDemo";
import { PAGE_DEMO } from "@/components/demo/demos";
import { PAGE_ICON } from "@/components/demo/icons";
import { AreaCards } from "@/components/platform/AreaCards";
import { AREAS_OVERVIEW } from "@/components/platform/areas";
import { BriefPage } from "@/components/platform/BriefPage";
import { AREA_ITEMS, AREAS_PATH } from "@/lib/practice-areas";
import { onSite } from "@/lib/site";

export const generateMetadata = (): Metadata => ({
  title: AREAS_OVERVIEW.title,
  description: AREAS_OVERVIEW.description,
  alternates: { canonical: onSite(AREAS_PATH) },
});

export default function PracticeAreas() {
  return <BriefPage page={AREAS_OVERVIEW} demo={<DemoPicker label="Practice area" items={AREA_ITEMS.map((a) => ({ name: a.name, icon: PAGE_ICON[a.slug], demo: PAGE_DEMO[a.slug] }))} />} cards={<AreaCards />} />;
}
