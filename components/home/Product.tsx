import { ArrowUpRight, LayoutGrid } from "lucide-react";
import Link from "next/link";
import { Rows, type RowItem } from "@/components/platform/Rows";
import { platformPath } from "@/lib/platform";
import { casePath } from "@/lib/use-cases";
import { Eyebrow } from "./Eyebrow";

const ROWS: RowItem[] = [
  { clip: "ask", title: "Answers that open the exact page", text: "Ask about a lease, a transcript or the whole matter. Select a citation and the document opens at that page, with the words highlighted. A quote that cannot be found in the file is flagged.", href: platformPath("matter-intelligence") },
  { clip: "table", title: "One question, answered for every contract", text: "Which leases can end early? Which contracts have no liability cap? Ask up to 20 questions of a whole folder and get one table, with the quote and page in every cell.", href: platformPath("document-review-matrix") },
  { clip: "redline", title: "Your playbook, applied to their draft", text: "Import the rules your firm already uses. Whitlock finds the clauses that break them and writes the edits as tracked changes in Word, with the reason beside each one.", href: platformPath("redlining-and-matter-email") },
  { clip: "timeline", title: "Find out who knew what, and when", text: "Whitlock reads emails, reports and testimony into one timeline. Ask when someone learned a fact, and it points to the earliest document that shows it.", href: casePath("case-chronologies") },
  { clip: "draft", title: "Drafts that begin with the facts of your case", text: "Start a motion, a discovery response or a letter from the documents in the matter. Open the testimony behind a fact as you edit, then format the draft for court or finish it in Word.", href: platformPath("work-product-drafting") },
];

/** How the work gets done: five jobs, each with the finding next to its document. */
export function Product() {
  return (
    <section className="h-wrap f-product">
      <div className="f-two">
        <div>
          <Eyebrow icon={LayoutGrid}>Product</Eyebrow>
          <h2>Built for real legal work</h2>
        </div>
        <p>Legal work has to stand up when someone checks it. Whitlock puts your documents, the answers and your drafts in one place, so the proof is always one click away.</p>
      </div>
      <Rows items={ROWS} />
      <Link href="/platform" className="h-btn plain small">View all features<ArrowUpRight size={14} aria-hidden /></Link>
    </section>
  );
}
