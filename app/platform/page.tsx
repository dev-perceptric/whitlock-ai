import type { Metadata } from "next";
import Link from "next/link";
import { Drawing } from "@/components/Drawing";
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
  <section className="h-wrap p-all">
    <h2>Explore the features</h2>
    <ul className="p-cards p-tools">
      {PLATFORM_GROUPS.flatMap((g) => g.items.map((i) => (
        <li key={i.slug}><Link href={platformPath(i.slug)}><Drawing figure={i.figure} flush /><i>{g.name}</i><b>{i.name}</b><span>{i.line}</span></Link></li>
      )))}
    </ul>
  </section>
);

export default function PlatformOverview() {
  return <PlatformPage page={OVERVIEW} extra={EXTRAS.overview} top={tools} />;
}
