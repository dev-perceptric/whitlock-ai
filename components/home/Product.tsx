import { ArrowUpRight, LayoutGrid } from "lucide-react";
import Link from "next/link";
import { Eyebrow } from "./Eyebrow";
import { ProductScenes } from "./ProductScenes";

/** How the work gets done, as three short scenes. */
export function Product() {
  return (
    <section className="h-wrap f-product">
      <div className="f-two">
        <div>
          <Eyebrow icon={LayoutGrid}>Product</Eyebrow>
          <h2>One workspace for the files, the questions and the finished draft.</h2>
          <Link href="/platform" className="h-btn plain small">View all features<ArrowUpRight size={14} aria-hidden /></Link>
        </div>
        <p>Add the files for a matter and ask what you need to know. Whitlock answers from those files, checks contracts against your firm’s own rules and prepares a draft that opens in Word.</p>
      </div>
      <ProductScenes />
    </section>
  );
}
