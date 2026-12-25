import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppDemo } from "@/components/demo/AppDemo";
import { PAGE_DEMO } from "@/components/demo/demos";
import { BriefPage, toCase } from "@/components/platform/BriefPage";
import { CASE_CONTENT } from "@/components/platform/cases";
import { onSite } from "@/lib/site";
import { caseItem, casePath, USE_ITEMS, USES_PATH } from "@/lib/use-cases";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const item = caseItem((await params).slug);
  if (!item) return {};
  const { title, description } = CASE_CONTENT[item.slug];
  return { title, description, alternates: { canonical: onSite(casePath(item.slug)) } };
}

const MORE = 3;

export default async function UseCasePage({ params }: Props) {
  const item = caseItem((await params).slug);
  if (!item) notFound();
  // The ones for the same kind of lawyer come first.
  const others = USE_ITEMS.filter((i) => i.slug !== item.slug).sort((a, b) => Number(b.area === item.area) - Number(a.area === item.area));
  return <BriefPage page={CASE_CONTENT[item.slug]} demo={<AppDemo name={PAGE_DEMO[item.slug]} />} up={{ name: "Use cases", href: USES_PATH, here: item.name }} next={{ title: "More use cases", links: others.slice(0, MORE).map(toCase) }} />;
}
