import type { Metadata } from "next";
import Link from "next/link";
import { Drawing } from "@/components/Drawing";
import { EXTRAS } from "@/components/platform/extras";
import { OVERVIEW } from "@/components/platform/pages";
import { PlatformPage } from "@/components/platform/PlatformPage";
import { SAMPLES } from "@/components/platform/samples";
import { ValuePicker } from "@/components/platform/ValueDemo";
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

const pictures = <ValuePicker label="Feature" items={PLATFORM_ITEMS.map((i) => ({ name: i.name, sample: SAMPLES[i.slug] }))} />;

export default function PlatformOverview() {
  return <PlatformPage page={OVERVIEW} demo={pictures} extra={EXTRAS.overview} top={tools} />;
}
