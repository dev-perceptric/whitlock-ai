import type { Metadata } from "next";
import { DemoPicker, type Pick } from "@/components/demo/AppDemo";
import { PAGE_DEMO } from "@/components/demo/demos";
import { PAGE_ICON } from "@/components/demo/icons";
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

/** One for each kind of document, enough to show the range. */
const EXAMPLES: Pick[] = ([
  ["NDA", "nda-review"],
  ["Data room", "diligence-issues-lists"],
  ["Deposition", "deposition-digests"],
  ["Discovery requests", "discovery-responses"],
  ["Lease", "lease-abstracts"],
  ["Severance offer", "severance-review"],
] as const).map(([name, slug]) => ({ name, icon: PAGE_ICON[slug], demo: PAGE_DEMO[slug] }));

export default function UseCases() {
  return <BriefPage page={CASES_OVERVIEW} demo={<DemoPicker label="Kind of document" items={EXAMPLES} />} cards={<CaseCards />} />;
}
