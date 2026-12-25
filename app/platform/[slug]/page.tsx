import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CONTENT } from "@/components/platform/pages";
import { EXTRAS } from "@/components/platform/extras";
import { PlatformPage } from "@/components/platform/PlatformPage";
import { SAMPLES } from "@/components/platform/samples";
import { ValueDemo } from "@/components/platform/ValueDemo";
import { platformItem, platformPath } from "@/lib/platform";
import { onSite } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const item = platformItem((await params).slug);
  if (!item) return {};
  const { title, description } = CONTENT[item.slug];
  return { title, description, alternates: { canonical: onSite(platformPath(item.slug)) } };
}

export default async function PlatformFeature({ params }: Props) {
  const item = platformItem((await params).slug);
  if (!item) notFound();
  return <PlatformPage page={CONTENT[item.slug]} demo={<ValueDemo sample={SAMPLES[item.slug]} />} extra={EXTRAS[item.slug]} name={item.name} />;
}
