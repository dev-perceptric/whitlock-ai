import { ArrowUpRight, CalendarClock, FilePen, ListChecks, Search, Table2, Workflow } from "lucide-react";
import { DemoPicker, type Pick } from "@/components/demo/AppDemo";
import { platformPath } from "@/lib/platform";
import { areaPath } from "@/lib/practice-areas";
import { onApp } from "@/lib/site";
import { WatchButton } from "./Film";

const JOBS: Pick[] = [
  { name: "Search", text: "Ask a question as you would ask a colleague. Each part of the answer links to its source.", href: platformPath("matter-intelligence"), icon: Search, demo: "search" },
  { name: "Compare", text: "Put the same questions to every contract and read the answers in one table.", href: platformPath("document-review-matrix"), icon: Table2, demo: "tables" },
  { name: "Review", text: "Your firm sets the standard. Whitlock checks the agreement against it, directly in Word.", href: platformPath("redlining-and-matter-email"), icon: ListChecks, demo: "word" },
  { name: "Draft", text: "Begin with a first draft built from your files, then refine it and download it for Word.", href: platformPath("work-product-drafting"), icon: FilePen, demo: "drafting" },
  { name: "Key dates", text: "Your team is reminded 90, 30 and 7 days before renewal and notice dates.", href: areaPath("real-estate"), icon: CalendarClock, demo: "dates" },
  { name: "Workflows", text: "Set out the steps once and apply them to recurring work, such as NDA reviews.", href: platformPath("practice-workflows"), icon: Workflow, demo: "workflows" },
];

/** What Whitlock is, then the app itself with a tab for each main job. */
export function Hero() {
  return (
    <>
      <section className="f-top">
        <h1>AI for law firms.</h1>
        <p>Whitlock searches your files, compares your contracts and prepares your drafts. Chat answers link to the passages behind them, so your lawyers can verify the work.</p>
        <div>
          <a href={onApp("/signup")} className="h-btn">Start free trial<ArrowUpRight size={15} aria-hidden /></a>
          <WatchButton />
        </div>
      </section>
      <section className="h-wrap f-panel" id="features" aria-label="What Whitlock does">
        <div><DemoPicker label="Feature" items={JOBS} /></div>
      </section>
    </>
  );
}
