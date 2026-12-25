import type { Metadata } from "next";
import { BriefPage } from "@/components/platform/BriefPage";
import { CaseCards } from "@/components/platform/CaseCards";
import { CASES_OVERVIEW } from "@/components/platform/cases";
import { onSite } from "@/lib/site";
import { USES_PATH } from "@/lib/use-cases";

export const generateMetadata = (): Metadata => ({
  title: CASES_OVERVIEW.title,
  description: CASES_OVERVIEW.description,
  alternates: { canonical: onSite(USES_PATH) },
});

export default function UseCases() {
  return <BriefPage page={CASES_OVERVIEW} cards={<CaseCards />} />;
}
