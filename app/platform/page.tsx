import type { Metadata } from "next";
import Link from "next/link";
import { EXTRAS } from "@/components/platform/extras";
import { OVERVIEW } from "@/components/platform/pages";
import { Cards, PlatformPage } from "@/components/platform/PlatformPage";
import { PLATFORM_GROUPS } from "@/lib/platform";
import { onSite } from "@/lib/site";

export const generateMetadata = (): Metadata => ({
  title: OVERVIEW.title,
  description: OVERVIEW.description,
  alternates: { canonical: onSite("/platform") },
});

/** Every tool, in groups. */
const tools = (
  <section className="h-wrap" style={{ paddingBottom: 0 }}>
    <h2>Pick the job you want help with</h2>
    <div style={{ marginTop: 40 }}>
      {PLATFORM_GROUPS.map((g) => <div key={g.name} className="p-group"><h3>{g.name}</h3><Cards items={g.items} /></div>)}
    </div>
    <p className="h-sub">Looking for how we keep client files safe? It’s all on our <Link href="/trust">security page</Link>.</p>
  </section>
);

export default function PlatformOverview() {
  return <PlatformPage page={OVERVIEW} extra={EXTRAS.overview} top={tools} />;
}
