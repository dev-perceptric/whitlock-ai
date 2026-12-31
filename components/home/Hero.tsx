import { ArrowUpRight, CalendarClock, FilePen, ListChecks, Search, Table2, Workflow } from "lucide-react";
import { DemoPicker, type Pick } from "@/components/demo/AppDemo";
import { platformPath } from "@/lib/platform";
import { areaPath } from "@/lib/practice-areas";
import { onApp } from "@/lib/site";
import { WatchButton } from "./Film";

const JOBS: Pick[] = [
  { name: "Search", text: "Ask about a contract or a whole matter. Select a citation to open the exact page.", href: platformPath("matter-intelligence"), icon: Search, demo: "search" },
  { name: "Compare", text: "Ask up to 20 questions of every contract. Each answer keeps its quote and page.", href: platformPath("document-review-matrix"), icon: Table2, demo: "tables" },
  { name: "Review", text: "Check a contract against your playbook in Word and accept the edits as tracked changes.", href: platformPath("redlining-and-matter-email"), icon: ListChecks, demo: "word" },
  { name: "Draft", text: "Start from a draft built on the facts in your files. Edit it, then download it for Word.", href: platformPath("work-product-drafting"), icon: FilePen, demo: "drafting" },
  { name: "Key dates", text: "Your team is reminded 90, 30 and 7 days before renewal and notice dates.", href: areaPath("real-estate"), icon: CalendarClock, demo: "dates" },
  { name: "Workflows", text: "Run a ready-made NDA review, deposition summary or lease abstract, or write your own.", href: platformPath("practice-workflows"), icon: Workflow, demo: "workflows" },
];

/** What Whitlock is, then the app itself with a tab for each main job. */
export function Hero() {
  return (
    <>
      <section className="f-top">
        <h1>Review contracts, build cases and draft with real sources</h1>
        <p>Whitlock is the AI workspace where law firms read, review and draft. Chat answers and review tables link to the exact passage, so your lawyers can check the work.</p>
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
