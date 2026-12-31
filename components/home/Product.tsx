import { ArrowUpRight, LayoutGrid } from "lucide-react";
import Link from "next/link";
import { Rows, type RowItem } from "@/components/platform/Rows";
import { platformPath } from "@/lib/platform";
import { Eyebrow } from "./Eyebrow";

const ROWS: RowItem[] = [
  { clip: "ask", title: "Every answer opens the page behind it", text: "Ask a question as you would ask a colleague. Select any sentence of the answer to read the passage that supports it.", href: platformPath("matter-intelligence") },
  { clip: "table", title: "Ask one question of every file", text: "Put the same question to a whole set of contracts. Each answer in the table keeps its quote and its page.", href: platformPath("document-review-matrix") },
  { clip: "redline", title: "Check contracts against your own standards", text: "Your playbook sets the terms. Whitlock marks the clauses that depart from it and suggests an edit to accept or reject in Word.", href: platformPath("redlining-and-matter-email") },
  { clip: "draft", title: "Begin with a draft built from the file", text: "Whitlock prepares a first draft from the facts in the matter, with the testimony or record behind each one.", href: platformPath("work-product-drafting") },
];

/** How the work gets done: four jobs, each with the finding next to its document. */
export function Product() {
  return (
    <section className="h-wrap f-product">
      <div className="f-two">
        <div>
          <Eyebrow icon={LayoutGrid}>Product</Eyebrow>
          <h2>See the answer and the document side by side.</h2>
        </div>
        <p>Add the files for a matter and ask what you need to know. Whitlock answers from those files and shows the passage behind each point, so your lawyers can check the work as they read.</p>
      </div>
      <Rows items={ROWS} />
      <Link href="/platform" className="h-btn plain small">View all features<ArrowUpRight size={14} aria-hidden /></Link>
    </section>
  );
}
