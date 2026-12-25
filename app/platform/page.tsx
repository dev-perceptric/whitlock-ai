import type { Metadata } from "next";
import Link from "next/link";
import { DemoPicker } from "@/components/demo/AppDemo";
import { PAGE_DEMO } from "@/components/demo/demos";
import { PAGE_ICON } from "@/components/demo/icons";
import { Drawing } from "@/components/Drawing";
import { WorksWith } from "@/components/demo/WorksWith";
import { EXTRAS } from "@/components/platform/extras";
import { OVERVIEW } from "@/components/platform/pages";
import { PlatformPage } from "@/components/platform/PlatformPage";
import { PLATFORM_GROUPS, PLATFORM_ITEMS, platformPath } from "@/lib/platform";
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

const demos = <DemoPicker label="Feature" items={PLATFORM_ITEMS.map((i) => ({ name: i.name, icon: PAGE_ICON[i.slug], demo: PAGE_DEMO[i.slug] }))} />;

export default function PlatformOverview() {
  return <PlatformPage page={OVERVIEW} demo={demos} extra={EXTRAS.overview} top={<>{tools}<WorksWith /></>} />;
}
