// The industry pages in one place: the menu, the footer and the sitemap all read this list.

export type IndustrySlug = "energy" | "healthcare" | "financial-services" | "technology" | "manufacturing" | "retail";

export type IndustryItem = { slug: IndustrySlug; name: string; line: string };

export const INDUSTRIES_PATH = "/industries";

export const INDUSTRY_ITEMS: IndustryItem[] = [
  { slug: "energy", name: "Energy", line: "Compare land leases and track what is due under each one." },
  { slug: "healthcare", name: "Healthcare", line: "Check vendor privacy agreements against your standards." },
  { slug: "financial-services", name: "Financial Services", line: "Find the limits and consents in loan agreements." },
  { slug: "technology", name: "Technology", line: "Compare data, AI and liability terms across agreements." },
  { slug: "manufacturing", name: "Manufacturing", line: "Review supply agreements and correct one-sided terms." },
  { slug: "retail", name: "Retail & Consumer Goods", line: "Track the notice and end dates of every store lease." },
];

export const industryPath = (slug: IndustrySlug) => `${INDUSTRIES_PATH}/${slug}`;

export const industryItem = (slug: string) => INDUSTRY_ITEMS.find((i) => i.slug === slug);
