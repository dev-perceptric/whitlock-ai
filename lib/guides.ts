// The guides in one place: the overview, the sitemap and each guide read this list. The text is in content/guides/<slug>.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { DemoName } from "@/components/demo/demos";
import { readGuide } from "./guide-text";
import type { FigureName } from "./hairline/figures";
import { PLANS, TRIAL_DAYS } from "./plans";

export type Guide = {
  slug: string;
  kind: "how-to" | "compare";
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
  /** Three other guides to read next. */
  next: [string, string, string];
};

export const GUIDES_PATH = "/blog";
export const guidePath = (slug: string) => `${GUIDES_PATH}/${slug}`;

const WORDS_A_MINUTE = 230;
const FIRST = "2026-12-26";

/** In the order the blog shows them. The first one has the wide card. */
export const GUIDES: Guide[] = [
  {
    slug: "best-ai-for-lawyers",
    kind: "compare",
    title: "11 Best AI Tools for Lawyers in 2027",
    h1: "11 Best AI Tools for Lawyers in 2027",
    description: "Compare 11 AI tools for lawyers in 2027, from legal research to contract review in Word, with pros, cons, public prices and trials.",
    demo: "search",
    figure: "podium",
    beside: ["gavel", "lens"],
    checked: FIRST,
    next: ["best-ai-contract-review-software", "best-deposition-summary-software", "how-to-review-a-contract-with-ai"],
  },
  {
    slug: "how-to-summarize-a-deposition",
    kind: "how-to",
    title: "How to Summarize a Deposition with AI: Steps and Example",
    h1: "How to Summarize a Deposition With AI",
    description: "Choose a format, record testimony with page and line, and list the admissions. Includes an example, a prompt and a checklist.",
    figure: "transcript",
    beside: ["microphone", "lens"],
    demo: "deposition",
    checked: FIRST,
    next: ["best-deposition-summary-software", "how-to-write-a-case-chronology", "how-to-respond-to-discovery-requests"],
  },
  {
    slug: "best-ai-contract-review-software",
    kind: "compare",
    title: "Best AI Contract Review Software: 7 Tools Compared",
    h1: "The Best AI Contract Review Software",
    description: "Seven AI contract review tools for law firms and in-house teams, with public prices, trials and sources. Includes a test for your own contract.",
    figure: "lens",
    beside: ["clause", "playbook"],
    checked: FIRST,
    next: ["how-to-review-a-contract-with-ai", "how-to-review-an-nda", "best-ai-for-lawyers"],
  },
  {
    slug: "how-to-review-a-contract-with-ai",
    kind: "how-to",
    title: "How to Review a Contract with AI: Steps and Checklist",
    h1: "How to Review a Contract With AI",
    description: "Six steps for a careful contract review with AI, a checklist of the terms to read, an example of a useful comment and a prompt to copy.",
    figure: "scales",
    beside: ["clause", "stamp"],
    demo: "word",
    checked: FIRST,
    next: ["best-ai-contract-review-software", "how-to-review-an-nda", "best-ai-for-lawyers"],
  },
  {
    slug: "how-to-abstract-a-lease",
    kind: "how-to",
    title: "How to Abstract a Lease with AI: Steps and Template",
    h1: "How to Abstract a Lease With AI",
    description: "What to record in a lease abstract, how to handle amendments and how to check the dates. Includes a template, an example and a prompt.",
    figure: "house",
    beside: ["keys", "calendar"],
    demo: "abstract",
    checked: FIRST,
    next: ["best-lease-abstraction-software", "how-to-review-a-contract-with-ai", "best-ai-for-lawyers"],
  },
  {
    slug: "best-lease-abstraction-software",
    kind: "compare",
    title: "Best Lease Abstraction Software: 5 Tools Compared",
    h1: "The Best Lease Abstraction Software",
    description: "Five lease abstraction tools for lawyers, owners and property managers, with prices, sources and the points to check before you choose.",
    figure: "keys",
    beside: ["house", "table"],
    checked: FIRST,
    next: ["how-to-abstract-a-lease", "best-ai-for-lawyers", "best-ai-contract-review-software"],
  },
  {
    slug: "how-to-review-an-nda",
    kind: "how-to",
    title: "How to Review an NDA with AI: Checklist and Example",
    h1: "How to Review an NDA With AI",
    description: "The terms to check in an NDA, the clauses that cause trouble and the notice US law requires. Includes a checklist, an example and a prompt.",
    figure: "nda",
    beside: ["letter", "shield"],
    demo: "nda",
    checked: FIRST,
    next: ["how-to-review-a-contract-with-ai", "best-ai-contract-review-software", "best-ai-for-lawyers"],
  },
  {
    slug: "best-deposition-summary-software",
    kind: "compare",
    title: "Best Deposition Summary Software: 5 Tools Compared",
    h1: "The Best Deposition Summary Software",
    description: "Five deposition summary tools compared by format, price and fit, with sources. Includes when to pay per summary and how to test a tool.",
    figure: "microphone",
    beside: ["transcript", "timeline"],
    checked: FIRST,
    next: ["how-to-summarize-a-deposition", "how-to-write-a-case-chronology", "best-ai-for-lawyers"],
  },
  {
    slug: "how-to-write-a-case-chronology",
    kind: "how-to",
    title: "How to Write a Case Chronology with AI: Steps and Example",
    h1: "How to Write a Case Chronology With AI",
    description: "Turn case documents into one dated table with sources, conflicts and gaps. Includes the columns to use, an example and a prompt.",
    figure: "clock",
    beside: ["files", "timeline"],
    demo: "events",
    checked: FIRST,
    next: ["how-to-summarize-a-deposition", "how-to-respond-to-discovery-requests", "best-ai-for-lawyers"],
  },
  {
    slug: "how-to-respond-to-discovery-requests",
    kind: "how-to",
    title: "How to Respond to Discovery Requests with AI",
    h1: "How to Respond to Discovery Requests With AI",
    description: "The federal deadlines, six steps from the request to service, and an example of a specific objection. Includes a prompt and a checklist.",
    figure: "stamp",
    beside: ["binder", "calendar"],
    demo: "discovery",
    checked: FIRST,
    next: ["how-to-summarize-a-deposition", "how-to-write-a-case-chronology", "best-ai-for-lawyers"],
  },
];

export const guideItem = (slug: string) => GUIDES.find((g) => g.slug === slug);

const dollars = (n: number) => `$${n}`;
// Prices and the trial come from the plans, so a guide can't fall behind the pricing page.
const VALUES: Record<string, string> = {
  "{starter}": dollars(PLANS.starter.pricePerSeat),
  "{team}": dollars(PLANS.team.pricePerSeat),
  "{firm}": dollars(PLANS.firm.pricePerSeat),
  "{trial}": String(TRIAL_DAYS),
};

export type GuideCard = Pick<Guide, "kind" | "h1" | "description" | "figure" | "beside" | "checked"> & { href: string; minutes: number; tools: number };

/** What a card says about an article, with how long it takes to read and how many tools it compares. */
export function guideCard({ slug, kind, h1, description, figure, beside, checked }: Guide): GuideCard {
  const text = guideText(slug);
  const tools = readGuide(text).sections.filter((s) => s.blocks.some((b) => b.kind === "p" && b.text.startsWith("**Pric"))).length;
  const minutes = Math.ceil(text.split("## Sources")[0].split(/\s+/).length / WORDS_A_MINUTE);
  return { kind, h1, description, figure, beside, checked, href: guidePath(slug), minutes, tools };
}

export const guideText = (slug: string) =>
  Object.entries(VALUES).reduce((text, [name, value]) => text.replaceAll(name, value), readFileSync(join(process.cwd(), "content/guides", `${slug}.md`), "utf8"));
