import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AREA_CONTENT } from "@/components/platform/areas";
import { BriefPage, toCase, toFeature } from "@/components/platform/BriefPage";
import { SAMPLES } from "@/components/platform/samples";
import { ValueDemo } from "@/components/platform/ValueDemo";
import { areaItem, areaPath, AREAS_PATH } from "@/lib/practice-areas";
import { onSite } from "@/lib/site";
import { USE_ITEMS } from "@/lib/use-cases";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const item = areaItem((await params).slug);
  if (!item) return {};
  const { title, description } = AREA_CONTENT[item.slug];
  return { title, description, alternates: { canonical: onSite(areaPath(item.slug)) } };
}

export default async function PracticeAreaPage({ params }: Props) {
  const item = areaItem((await params).slug);
  if (!item) notFound();
  const page = AREA_CONTENT[item.slug];
  const links = [...USE_ITEMS.filter((u) => u.area === item.slug).map(toCase), ...(page.also ?? []).flatMap(toFeature)];
  return <BriefPage page={page} demo={<ValueDemo sample={SAMPLES[item.slug]} />} up={{ name: "Practice areas", href: AREAS_PATH, here: item.name }} next={{ title: "Learn more", links }} />;
}
