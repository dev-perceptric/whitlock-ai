import type { Metadata } from "next";
import { BriefPage } from "@/components/platform/BriefPage";
import { CaseCards } from "@/components/platform/CaseCards";
import { CASES_OVERVIEW } from "@/components/platform/cases";
import { SAMPLES } from "@/components/platform/samples";
import { ValuePicker } from "@/components/platform/ValueDemo";
import { onSite } from "@/lib/site";
import { USES_PATH } from "@/lib/use-cases";

export const generateMetadata = (): Metadata => ({
  title: CASES_OVERVIEW.title,
  description: CASES_OVERVIEW.description,
  alternates: { canonical: onSite(USES_PATH) },
});

/** One for each kind of document, enough to show the range. */
const EXAMPLES = [
  { name: "NDA", sample: SAMPLES["nda-review"] },
  { name: "Data room", sample: SAMPLES["diligence-issues-lists"] },
  { name: "Deposition", sample: SAMPLES["deposition-digests"] },
  { name: "Discovery requests", sample: SAMPLES["discovery-responses"] },
  { name: "Lease", sample: SAMPLES["lease-abstracts"] },
  { name: "Severance offer", sample: SAMPLES["severance-review"] },
];

export default function UseCases() {
  return <BriefPage page={CASES_OVERVIEW} demo={<ValuePicker label="Kind of document" items={EXAMPLES} />} cards={<CaseCards />} />;
}
