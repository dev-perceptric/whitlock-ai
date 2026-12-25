import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppDemo } from "@/components/demo/AppDemo";
import { PAGE_DEMO } from "@/components/demo/demos";
import { BriefPage, toLearn } from "@/components/platform/BriefPage";
import { INDUSTRY_CONTENT } from "@/components/platform/industries";
import { INDUSTRIES_PATH, industryItem, industryPath } from "@/lib/industries";
import { onSite } from "@/lib/site";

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
  return <BriefPage page={page} demo={<AppDemo name={PAGE_DEMO[item.slug]} />} up={{ name: "Industries", href: INDUSTRIES_PATH, here: item.name }} next={{ title: "Learn more", links: toLearn(page.learn) }} />;
}
