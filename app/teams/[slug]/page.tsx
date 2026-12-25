import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DemoPicker } from "@/components/demo/AppDemo";
import { STEP_ICON } from "@/components/demo/icons";
import { BriefPage, toLearn } from "@/components/platform/BriefPage";
import { TEAM_CONTENT } from "@/components/platform/teams";
import { onSite } from "@/lib/site";
import { teamItem, teamPath } from "@/lib/teams";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const item = teamItem((await params).slug);
  if (!item) return {};
  const { title, description } = TEAM_CONTENT[item.slug];
  return { title, description, alternates: { canonical: onSite(teamPath(item.slug)) } };
}

export default async function TeamPage({ params }: Props) {
  const item = teamItem((await params).slug);
  if (!item) notFound();
  const page = TEAM_CONTENT[item.slug];
  return <BriefPage page={page} demo={<DemoPicker label="Task" items={page.demos.map((d) => ({ ...d, icon: STEP_ICON[d.icon] }))} />} next={{ title: "Learn more", links: toLearn(page.learn) }} />;
}
