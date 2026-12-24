import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CaseList } from "@/components/platform/CaseCards";
import { CaseSteps } from "@/components/platform/CaseSteps";
import { CASE_CONTENT, CASE_EXTRAS, CASE_NOTE } from "@/components/platform/cases";
import { PlatformPage } from "@/components/platform/PlatformPage";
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
  return (
    <PlatformPage
      page={CASE_CONTENT[item.slug]}
      extra={CASE_EXTRAS[item.slug]}
      name={item.name}
      up={{ name: "Use Cases", href: USES_PATH }}
      note={CASE_NOTE}
      top={<CaseSteps item={item} />}
      more={<div className="c-more"><h3>More jobs to try</h3><CaseList items={others.slice(0, MORE)} /></div>}
    />
  );
}
