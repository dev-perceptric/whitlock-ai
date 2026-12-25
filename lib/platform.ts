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
      { slug: "matter-intelligence", name: "Matter search", line: "Search matter files and verify each source" },
      { slug: "document-review-matrix", name: "Review tables", line: "Review many agreements in a single table" },
      { slug: "work-product-drafting", name: "Document drafting", line: "Prepare, edit and format legal documents" },
      { slug: "practice-workflows", name: "Workflows", line: "Apply consistent steps to recurring work" },
      { slug: "redlining-and-matter-email", name: "Contract review", line: "Review against your standards in Word" },
    ],
  },
  {
    name: "Injury cases",
    items: [
      { slug: "medical-chronologies", name: "Medical chronologies", line: "Organize treatment records by date" },
      { slug: "medical-specials", name: "Medical specials", line: "Total charges by provider" },
      { slug: "settlement-demands", name: "Demand letters", line: "Draft demands from the case record" },
    ],
  },
];

export const PLATFORM_ITEMS = PLATFORM_GROUPS.flatMap((g) => g.items);

export const platformPath = (slug: PlatformSlug) => `/platform/${slug}`;

export const platformItem = (slug: string) => PLATFORM_ITEMS.find((i) => i.slug === slug);
