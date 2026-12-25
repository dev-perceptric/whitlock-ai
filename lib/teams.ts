// The pages for each kind of legal team: the menu, the footer and the sitemap all read this list.

export type TeamSlug = "in-house" | "law-firms";

export type TeamItem = { slug: TeamSlug; name: string; line: string };

export const TEAM_ITEMS: TeamItem[] = [
  { slug: "in-house", name: "In-house Teams", line: "Review incoming contracts against company standards." },
  { slug: "law-firms", name: "Law Firms", line: "Search, draft and keep each client’s matter separate." },
];

export const teamPath = (slug: TeamSlug) => `/teams/${slug}`;

export const teamItem = (slug: string) => TEAM_ITEMS.find((t) => t.slug === slug);
