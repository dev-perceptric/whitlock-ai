import { CalendarClock, FilePen, ListChecks, Search, Table2, Workflow } from "lucide-react";
import Link from "next/link";
import { DemoPicker, type Pick } from "@/components/demo/AppDemo";
import { platformPath } from "@/lib/platform";
import { areaPath } from "@/lib/practice-areas";

const FEATURES: Pick[] = [
  {
    name: "Search files",
    text: "Ask a question in plain English. Each part of the answer links to its source.",
    href: platformPath("matter-intelligence"),
    icon: Search,
    demo: "search",
  },
  {
    name: "Compare contracts",
    text: "Ask every contract the same questions and see the answers in one table.",
    href: platformPath("document-review-matrix"),
    icon: Table2,
    demo: "tables",
  },
  {
    name: "Review contracts",
    text: "Check an agreement against your firm’s standards, directly in Word.",
    href: platformPath("redlining-and-matter-email"),
    icon: ListChecks,
    demo: "word",
  },
  {
    name: "Draft documents",
    text: "Prepare a first draft from your files, then download it for Word.",
    href: platformPath("work-product-drafting"),
    icon: FilePen,
    demo: "drafting",
  },
  {
    name: "Track key dates",
    text: "Receive reminders 90, 30 and 7 days before renewal and notice dates.",
    href: areaPath("real-estate"),
    icon: CalendarClock,
    demo: "dates",
  },
  {
    name: "Run workflows",
    text: "Apply the same steps to recurring work, such as NDA reviews.",
    href: platformPath("practice-workflows"),
    icon: Workflow,
    demo: "workflows",
  },
];

/** What Whitlock does: one demo and one sentence for each main feature. */
export function Features() {
  return (
    <section className="h-wrap f-features" id="features">
      <div className="f-line">
        <h2>One workspace for legal work</h2>
        <Link href="/platform" className="f-more">View all features</Link>
      </div>
      <DemoPicker label="Feature" items={FEATURES} />
    </section>
  );
}
