import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GuidePage } from "@/components/guides/GuidePage";
import { liveGuide, guidePath } from "@/lib/guides";
import { onSite } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const guide = liveGuide((await params).slug);
  if (!guide) return {};
  const { title, description, slug } = guide;
  return { title, description, alternates: { canonical: onSite(guidePath(slug)) } };
}

export default async function Page({ params }: Props) {
  const guide = liveGuide((await params).slug);
  if (!guide) notFound();
  return <GuidePage guide={guide} />;
}
