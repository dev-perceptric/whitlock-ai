import type { Metadata } from "next";
import { BlogList } from "@/components/guides/BlogList";
import "@/components/guides/guides.css";
import { Closing } from "@/components/home/Closing";
import "@/components/platform/platform.css";
import { PublicShell } from "@/components/PublicShell";
import { guideCard, GUIDES, GUIDES_PATH } from "@/lib/guides";
import { onSite } from "@/lib/site";

export const generateMetadata = (): Metadata => ({
  title: "Whitlock Blog: Legal AI Guides and Comparisons",
  description: "Practical guides to legal work with AI: how to summarize depositions, abstract leases, review contracts and answer discovery, and how the software compares.",
  alternates: { canonical: onSite(GUIDES_PATH) },
});

export default function Blog() {
  return (
    <PublicShell last={<Closing title="Try Whitlock at your firm" />}>
      <div className="s-head">
        <h1>The Whitlock blog</h1>
        <p>Steps, templates and examples for common legal tasks, and sourced comparisons of the software that helps with them.</p>
      </div>
      <BlogList cards={GUIDES.map(guideCard)} />
    </PublicShell>
  );
}
