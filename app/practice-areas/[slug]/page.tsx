import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AREA_CONTENT } from "@/components/platform/areas";
import { PlatformPage } from "@/components/platform/PlatformPage";
import { areaItem, areaPath } from "@/lib/practice-areas";
import { onSite } from "@/lib/site";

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
  return <PlatformPage page={AREA_CONTENT[item.slug]} slug={item.slug} name={item.name} area={item} />;
}
