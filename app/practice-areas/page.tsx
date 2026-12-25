import type { Metadata } from "next";
import { AreaCards } from "@/components/platform/AreaCards";
import { AREAS_OVERVIEW } from "@/components/platform/areas";
import { BriefPage } from "@/components/platform/BriefPage";
import { SAMPLES } from "@/components/platform/samples";
import { ValuePicker } from "@/components/platform/ValueDemo";
import { AREA_ITEMS, AREAS_PATH } from "@/lib/practice-areas";
import { onSite } from "@/lib/site";

export const generateMetadata = (): Metadata => ({
  title: AREAS_OVERVIEW.title,
  description: AREAS_OVERVIEW.description,
  alternates: { canonical: onSite(AREAS_PATH) },
});

export default function PracticeAreas() {
  return <BriefPage page={AREAS_OVERVIEW} demo={<ValuePicker label="Practice area" items={AREA_ITEMS.map((a) => ({ name: a.name, sample: SAMPLES[a.slug] }))} />} cards={<AreaCards />} />;
}
