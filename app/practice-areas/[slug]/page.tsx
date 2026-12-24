import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AreaJobs } from "@/components/platform/AreaJobs";
import { AREA_CONTENT } from "@/components/platform/areas";
import { EXTRAS } from "@/components/platform/extras";
import { PlatformPage } from "@/components/platform/PlatformPage";
import { AREA_ITEMS, areaItem, areaPath, AREAS_PATH } from "@/lib/practice-areas";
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
  const others = AREA_ITEMS.filter((a) => a.slug !== item.slug);
  return (
    <PlatformPage
      page={AREA_CONTENT[item.slug]}
      extra={EXTRAS[item.slug]}
      name={item.name}
      up={{ name: "Practice Areas", href: AREAS_PATH }}
      top={<AreaJobs area={item.area} />}
      more={<p className="p-others">Other practice areas: {others.map((a) => <Link key={a.slug} href={areaPath(a.slug)}>{a.name}</Link>)}</p>}
    />
  );
}
