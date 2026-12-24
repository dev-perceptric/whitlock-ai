import type { Metadata } from "next";
import { OVERVIEW } from "@/components/platform/pages";
import { PlatformPage } from "@/components/platform/PlatformPage";
import { onSite } from "@/lib/site";

export const generateMetadata = (): Metadata => ({
  title: OVERVIEW.title,
  description: OVERVIEW.description,
  alternates: { canonical: onSite("/platform") },
});

export default function PlatformOverview() {
  return <PlatformPage page={OVERVIEW} slug="overview" />;
}
