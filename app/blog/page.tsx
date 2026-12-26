import type { Metadata } from "next";
import { BlogList } from "@/components/guides/BlogList";
import "@/components/guides/guides.css";
import { Closing } from "@/components/home/Closing";
import "@/components/platform/platform.css";
import { PublicShell } from "@/components/PublicShell";
import { guideCard, GUIDES_PATH, liveGuides } from "@/lib/guides";
import { onSite } from "@/lib/site";

// An article appears on its day, so the list is made when someone opens it.
export const dynamic = "force-dynamic";

export const generateMetadata = (): Metadata => ({
  title: "Whitlock Blog: Legal AI Guides and Comparisons",
  description: "Practical guides to legal work with AI: how to summarize depositions, abstract leases, review contracts and answer discovery, and how the software compares.",
  alternates: { canonical: onSite(GUIDES_PATH) },
});

export default function Blog() {
  const cards = liveGuides().map(guideCard);
  return (
    <PublicShell last={<Closing title="Try Whitlock at your firm" />}>
      <div className="s-head">
        <h1>The Whitlock blog</h1>
        <p>Steps, templates and examples for common legal tasks, and sourced comparisons of the software that helps with them.</p>
      </div>
      {cards.length ? <BlogList cards={cards} /> : <p className="b-none">The first articles appear here soon.</p>}
    </PublicShell>
  );
}
