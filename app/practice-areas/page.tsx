import type { Metadata } from "next";
import { AreaCards } from "@/components/platform/AreaCards";
import { AREAS_OVERVIEW } from "@/components/platform/areas";
import { EXTRAS } from "@/components/platform/extras";
import { PlatformPage } from "@/components/platform/PlatformPage";
import { AREAS_PATH } from "@/lib/practice-areas";
import { onSite } from "@/lib/site";

export const generateMetadata = (): Metadata => ({
  title: AREAS_OVERVIEW.title,
  description: AREAS_OVERVIEW.description,
  alternates: { canonical: onSite(AREAS_PATH) },
});

export default function PracticeAreas() {
  return <PlatformPage page={AREAS_OVERVIEW} extra={EXTRAS.areas} name="Practice Areas" top={<AreaCards />} />;
}
