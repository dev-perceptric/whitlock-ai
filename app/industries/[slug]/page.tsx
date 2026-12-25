import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppDemo } from "@/components/demo/AppDemo";
import { PAGE_DEMO } from "@/components/demo/demos";
import { BriefPage, toCase, toFeature } from "@/components/platform/BriefPage";
import { INDUSTRY_CONTENT } from "@/components/platform/industries";
import { INDUSTRIES_PATH, industryItem, industryPath } from "@/lib/industries";
import type { PlatformSlug } from "@/lib/platform";
import { onSite } from "@/lib/site";
import { caseItem } from "@/lib/use-cases";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const item = industryItem((await params).slug);
  if (!item) return {};
  const { title, description } = INDUSTRY_CONTENT[item.slug];
  return { title, description, alternates: { canonical: onSite(industryPath(item.slug)) } };
}

export default async function IndustryPage({ params }: Props) {
  const item = industryItem((await params).slug);
  if (!item) notFound();
  const page = INDUSTRY_CONTENT[item.slug];
  const links = page.learn.flatMap((slug) => {
    const useCase = caseItem(slug);
    return useCase ? [toCase(useCase)] : toFeature(slug as PlatformSlug);
  });
  return <BriefPage page={page} demo={<AppDemo name={PAGE_DEMO[item.slug]} />} up={{ name: "Industries", href: INDUSTRIES_PATH, here: item.name }} next={{ title: "Learn more", links }} />;
}
