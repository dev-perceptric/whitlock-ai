import Link from "next/link";
import { MORE_SAMPLES, SAMPLES } from "@/components/platform/samples";
import { ValuePicker, type Pick } from "@/components/platform/ValueDemo";
import { platformPath } from "@/lib/platform";
import { areaPath } from "@/lib/practice-areas";

const FEATURES: Pick[] = [
  {
    name: "Search files",
    text: "Ask a question in plain English. Each part of the answer links to its source.",
    href: platformPath("matter-intelligence"),
    sample: SAMPLES["matter-intelligence"],
  },
  {
    name: "Compare contracts",
    text: "Ask every contract the same questions and see the answers in one table.",
    href: platformPath("document-review-matrix"),
    sample: SAMPLES["document-review-matrix"],
  },
  {
    name: "Review contracts",
    text: "Check an agreement against your firm’s standards, directly in Word.",
    href: platformPath("redlining-and-matter-email"),
    sample: SAMPLES["redlining-and-matter-email"],
  },
  {
    name: "Draft documents",
    text: "Prepare a first draft from your files, then download it for Word.",
    href: platformPath("work-product-drafting"),
    sample: SAMPLES["work-product-drafting"],
  },
  {
    name: "Track key dates",
    text: "Receive reminders 90, 30 and 7 days before renewal and notice dates.",
    href: areaPath("real-estate"),
    sample: MORE_SAMPLES.dates,
  },
  {
    name: "Run workflows",
    text: "Apply the same steps to recurring work, such as NDA reviews.",
    href: platformPath("practice-workflows"),
    sample: SAMPLES["practice-workflows"],
  },
];

/** What Whitlock does: one picture and one sentence for each main feature. */
export function Features() {
  return (
    <section className="h-wrap f-features" id="features">
      <div className="f-line">
        <h2>One workspace for legal work</h2>
        <Link href="/platform" className="f-more">View all features</Link>
      </div>
      <ValuePicker label="Feature" items={FEATURES} />
    </section>
  );
}
