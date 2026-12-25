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
      { slug: "matter-intelligence", name: "Ask your files", line: "Get an answer, and see the sentence it came from" },
      { slug: "document-review-matrix", name: "Compare contracts", line: "One table, with a row for each contract" },
      { slug: "work-product-drafting", name: "Write documents", line: "First drafts you can edit, download or set out for court" },
      { slug: "practice-workflows", name: "Run ready-made tasks", line: "Legal jobs with the steps already set up" },
      { slug: "redlining-and-matter-email", name: "Check a contract", line: "Fix a draft in Word, and file email from Outlook" },
    ],
  },
  {
    name: "Injury cases",
    items: [
      { slug: "medical-chronologies", name: "Medical timelines", line: "Visits, gaps and missing records in date order" },
      { slug: "medical-specials", name: "Medical bills", line: "Bills added up by provider" },
      { slug: "settlement-demands", name: "Demand letters", line: "A first draft, with sources you can check" },
    ],
  },
];

export const PLATFORM_ITEMS = PLATFORM_GROUPS.flatMap((g) => g.items);

export const platformPath = (slug: PlatformSlug) => `/platform/${slug}`;

export const platformItem = (slug: string) => PLATFORM_ITEMS.find((i) => i.slug === slug);
