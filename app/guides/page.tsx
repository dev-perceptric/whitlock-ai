import type { Metadata } from "next";
import { GuideCards } from "@/components/guides/GuideCards";
import { Closing } from "@/components/home/Closing";
import "@/components/platform/platform.css";
import { PublicShell } from "@/components/PublicShell";
import { GUIDES, GUIDES_PATH, type Guide } from "@/lib/guides";
import { onSite } from "@/lib/site";

export const generateMetadata = (): Metadata => ({
  title: "Legal AI Guides for Law Firms | Whitlock",
  description: "Practical guides to legal work with AI: how to summarize depositions, abstract leases, review contracts and answer discovery, and how the software compares.",
  alternates: { canonical: onSite(GUIDES_PATH) },
});

const of = (kind: Guide["kind"]) => GUIDES.filter((g) => g.kind === kind);

export default function Guides() {
  return (
    <PublicShell last={<><GuideCards title="How to do the work" guides={of("how-to")} /><GuideCards title="How the software compares" guides={of("compare")} /><Closing title="Try Whitlock at your firm" /></>}>
      <div className="s-head">
        <h1>Guides to legal work with AI</h1>
        <p>Steps, templates and examples for common legal tasks, and sourced comparisons of the software that helps with them.</p>
      </div>
    </PublicShell>
  );
}
