import type { Metadata } from "next";
import Link from "next/link";
import { EXTRAS } from "@/components/platform/extras";
import { OVERVIEW } from "@/components/platform/pages";
import { PlatformPage } from "@/components/platform/PlatformPage";
import { PLATFORM_GROUPS, platformPath } from "@/lib/platform";
import { onSite } from "@/lib/site";

export const generateMetadata = (): Metadata => ({
  title: OVERVIEW.title,
  description: OVERVIEW.description,
  alternates: { canonical: onSite("/platform") },
});

/** Every tool in one grid, so no row is left short. */
const tools = (
  <section className="h-wrap" style={{ paddingBottom: 0 }}>
    <h2>Pick the job you want help with</h2>
    <ul className="p-cards p-tools">
      {PLATFORM_GROUPS.flatMap((g) => g.items.map((i) => (
        <li key={i.slug}><Link href={platformPath(i.slug)}><i>{g.name}</i><b>{i.name}</b><span>{i.line}</span></Link></li>
      )))}
    </ul>
    <p className="h-sub">Looking for how we keep client files safe? It’s all on our <Link href="/trust">security page</Link>.</p>
  </section>
);

export default function PlatformOverview() {
  return <PlatformPage page={OVERVIEW} extra={EXTRAS.overview} top={tools} />;
}
