// The Platform pages in one place: the menu, the footer, the overview and the sitemap all read this list.

export type PlatformSlug =
  | "matter-intelligence"
  | "document-review-matrix"
  | "work-product-drafting"
  | "practice-workflows"
  | "redlining-and-matter-email"
  | "medical-chronologies"
  | "medical-specials"
  | "settlement-demands";

export type PlatformItem = { slug: PlatformSlug; name: string; line: string };

export const PLATFORM_GROUPS: { name: string; items: PlatformItem[] }[] = [
  {
    name: "Every matter",
    items: [
      { slug: "matter-intelligence", name: "Matter Intelligence", line: "Ask the case file, open the page behind the answer" },
      { slug: "document-review-matrix", name: "Document Review Matrix", line: "One question, answered across every file" },
      { slug: "work-product-drafting", name: "Work Product Drafting", line: "First drafts you can edit and lay out for court" },
      { slug: "practice-workflows", name: "Practice Workflows", line: "Legal jobs with the steps already set up" },
      { slug: "redlining-and-matter-email", name: "Redlining & Matter Email", line: "Tracked changes in Word, email filed from Outlook" },
    ],
  },
  {
    name: "Injury cases",
    items: [
      { slug: "medical-chronologies", name: "Medical Chronologies", line: "Visits, gaps and missing records in date order" },
      { slug: "medical-specials", name: "Medical Specials", line: "Bills added up by provider" },
      { slug: "settlement-demands", name: "Settlement Demands", line: "Demand letters with sources you can check" },
    ],
  },
];

export const PLATFORM_ITEMS = PLATFORM_GROUPS.flatMap((g) => g.items);

export const platformPath = (slug: PlatformSlug) => `/platform/${slug}`;

export const platformItem = (slug: string) => PLATFORM_ITEMS.find((i) => i.slug === slug);
