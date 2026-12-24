import type { Metadata } from "next";
import { CaseCards } from "@/components/platform/CaseCards";
import { CASES_EXTRA, CASES_OVERVIEW } from "@/components/platform/cases";
import { PlatformPage } from "@/components/platform/PlatformPage";
import { onSite } from "@/lib/site";
import { USES_PATH } from "@/lib/use-cases";

export const generateMetadata = (): Metadata => ({
  title: CASES_OVERVIEW.title,
  description: CASES_OVERVIEW.description,
  alternates: { canonical: onSite(USES_PATH) },
});

export default function UseCases() {
  return <PlatformPage page={CASES_OVERVIEW} extra={CASES_EXTRA} name="Use Cases" top={<CaseCards />} />;
}
