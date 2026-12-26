// The blog's articles. Each file in content/guides has its title and settings at the top and its text below.
// content/schedule.json says the day each one goes live, at 9 in the morning in New York.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { DemoName } from "@/components/demo/demos";
import SCHEDULE from "@/content/schedule.json";
import { readGuide } from "./guide-text";
import type { FigureName } from "./hairline/figures";
import { PLANS, TRIAL_DAYS } from "./plans";
import { fillTools } from "./tools";

export type Guide = {
  slug: string;
  kind: "how-to" | "list" | "versus" | "pricing";
  /** For search results, up to 60 characters. */
  title: string;
  h1: string;
  /** For search results, up to 160 characters. */
  description: string;
  /** The drawing on its cover, and the two that stand beside it where there is room. */
  figure: FigureName;
  beside: [FigureName, FigureName];
  /** The job in the app that goes with the guide. */
  demo?: DemoName;
  /** The day its facts were last checked, as in 2026-12-26. */
  checked: string;
  /** The day it goes live. */
  date: string;
  /** Three other guides to read next. */
  next: string[];
};

export const GUIDES_PATH = "/blog";
export const guidePath = (slug: string) => `${GUIDES_PATH}/${slug}`;

const WORDS_A_MINUTE = 230;
const CARDS = 3;
const LIVE_AT = "T09:00:00-05:00";
const DIR = join(process.cwd(), "content/guides");
const DATES: Record<string, string> = SCHEDULE;

const split = (list: string) => list.split(", ");

function readFile(slug: string): Guide & { text: string } {
  const [, head, ...text] = readFileSync(join(DIR, `${slug}.md`), "utf8").split(/^---$/m);
  const set = Object.fromEntries(head.trim().split("\n").map((l) => [l.slice(0, l.indexOf(":")), l.slice(l.indexOf(":") + 2)]));
  return { ...set, slug, date: DATES[slug], beside: split(set.beside), next: split(set.next), text: text.join("---").trim() } as Guide & { text: string };
}

const FILES = readdirSync(DIR).filter((f) => f.endsWith(".md")).map((f) => readFile(f.slice(0, -3)));
const order = Object.keys(DATES);

/** Every article, the newest first, with those still to come. */
export const GUIDES: Guide[] = FILES.map(({ text: _, ...g }) => g).sort((a, b) => b.date.localeCompare(a.date) || order.indexOf(a.slug) - order.indexOf(b.slug));

// SHOW_SCHEDULED=1 shows the articles still to come, to read them before their day.
const isLive = (g: Guide) => process.env.SHOW_SCHEDULED === "1" || Date.now() >= Date.parse(g.date + LIVE_AT);

/** The articles people can read now, the newest first. */
export const liveGuides = () => GUIDES.filter(isLive);
export const liveGuide = (slug: string) => liveGuides().find((g) => g.slug === slug);

/** Three articles to read next. One that is still to come gives its place to another of the same kind. */
export function nextGuides(guide: Guide): Guide[] {
  const live = liveGuides().filter((g) => g.slug !== guide.slug);
  const named = live.filter((g) => guide.next.includes(g.slug));
  const others = live.filter((g) => !named.includes(g));
  return [...named, ...others.filter((g) => g.kind === guide.kind), ...others.filter((g) => g.kind !== guide.kind)].slice(0, CARDS);
}

const dollars = (n: number) => `$${n}`;
// Prices and the trial come from the plans, so a guide can't fall behind the pricing page.
const VALUES: Record<string, string> = {
  "{starter}": dollars(PLANS.starter.pricePerSeat),
  "{team}": dollars(PLANS.team.pricePerSeat),
  "{firm}": dollars(PLANS.firm.pricePerSeat),
  "{trial}": String(TRIAL_DAYS),
};

/** The full text of an article, with prices, pictures and sources in place. */
export const guideText = (slug: string) =>
  fillTools(Object.entries(VALUES).reduce((text, [name, value]) => text.replaceAll(name, value), FILES.find((f) => f.slug === slug)?.text ?? ""));

// Finds a link to an article: [how to abstract a lease](/blog/how-to-abstract-a-lease).
// https://regex101.com/?regex=%5C%5B(%5B%5E%5C%5D%5D%2B)%5C%5D%5C(%5C%2Fblog%5C%2F(%5B%5Cw-%5D%2B)%5C)&flags=g&testString=%5Ba%20lease%5D(%2Fblog%2Fa-lease)
const TO_GUIDE = /\[([^\]]+)\]\(\/blog\/([\w-]+)\)/g;

/** The text people see now. A link to an article that is still to come stays as plain words until its day. */
export const liveText = (slug: string) => guideText(slug).replace(TO_GUIDE, (link, words, to) => (liveGuide(to) ? link : words));

export type GuideCard = Pick<Guide, "kind" | "h1" | "description" | "figure" | "beside" | "date"> & { href: string; minutes: number; tools: number };

/** What a card says about an article, with how long it takes to read and how many tools it compares. */
export function guideCard({ slug, kind, h1, description, figure, beside, date }: Guide): GuideCard {
  const text = guideText(slug);
  const tools = kind === "list" ? readGuide(text).sections.filter((s) => s.blocks.some((b) => b.kind === "p" && b.text.startsWith("**Pric"))).length : 0;
  const minutes = Math.ceil(text.split("## Sources")[0].split(/\s+/).length / WORDS_A_MINUTE);
  return { kind, h1, description, figure, beside, date, href: guidePath(slug), minutes, tools };
}
