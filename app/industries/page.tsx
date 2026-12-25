import type { Metadata } from "next";
import { DemoPicker } from "@/components/demo/AppDemo";
import { PAGE_DEMO } from "@/components/demo/demos";
import { PAGE_ICON } from "@/components/demo/icons";
import { IndustryCards } from "@/components/platform/AreaCards";
import { BriefPage } from "@/components/platform/BriefPage";
import { INDUSTRIES_OVERVIEW } from "@/components/platform/industries";
import { INDUSTRIES_PATH, INDUSTRY_ITEMS } from "@/lib/industries";
import { onSite } from "@/lib/site";

export const generateMetadata = (): Metadata => ({
  title: INDUSTRIES_OVERVIEW.title,
  description: INDUSTRIES_OVERVIEW.description,
  alternates: { canonical: onSite(INDUSTRIES_PATH) },
});

export default function Industries() {
  return <BriefPage page={INDUSTRIES_OVERVIEW} demo={<DemoPicker label="Industry" items={INDUSTRY_ITEMS.map((i) => ({ name: i.name, icon: PAGE_ICON[i.slug], demo: PAGE_DEMO[i.slug] }))} />} cards={<IndustryCards />} />;
}
