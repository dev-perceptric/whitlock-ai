// The guides in one place: the overview, the sitemap and each guide read this list. The text is in content/guides/<slug>.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { DemoName } from "@/components/demo/demos";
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
  /** Under the name on a card. */
  line: string;
  figure: FigureName;
  /** The job in the app that goes with the guide. */
  demo?: DemoName;
  /** The day its facts were last checked, as in 2026-12-26. */
  checked: string;
  /** Three other guides to read next. */
  next: [string, string, string];
};

export const GUIDES_PATH = "/guides";
export const guidePath = (slug: string) => `${GUIDES_PATH}/${slug}`;

const FIRST = "2026-12-26";

export const GUIDES: Guide[] = [
  {
    slug: "how-to-summarize-a-deposition",
    kind: "how-to",
    title: "How to Summarize a Deposition with AI: Steps and Example",
    h1: "How to summarize a deposition with AI",
    description: "Choose a format, record testimony with page and line, and list the admissions. Includes an example, a prompt and a checklist.",
    line: "Formats, steps and an example",
    figure: "transcript",
    demo: "deposition",
    checked: FIRST,
    next: ["best-deposition-summary-software", "how-to-write-a-case-chronology", "how-to-respond-to-discovery-requests"],
  },
  {
    slug: "how-to-abstract-a-lease",
    kind: "how-to",
    title: "How to Abstract a Lease with AI: Steps and Template",
    h1: "How to abstract a lease with AI",
    description: "What to record in a lease abstract, how to handle amendments and how to check the dates. Includes a template, an example and a prompt.",
    line: "A template, steps and an example",
    figure: "house",
    demo: "abstract",
    checked: FIRST,
    next: ["best-lease-abstraction-software", "how-to-review-a-contract-with-ai", "best-ai-for-lawyers"],
  },
  {
    slug: "how-to-review-a-contract-with-ai",
    kind: "how-to",
    title: "How to Review a Contract with AI: Steps and Checklist",
    h1: "How to review a contract with AI",
    description: "Six steps for a careful contract review with AI, a checklist of the terms to read, an example of a useful comment and a prompt to copy.",
    line: "Six steps and a checklist",
    figure: "scales",
    demo: "word",
    checked: FIRST,
    next: ["best-ai-contract-review-software", "how-to-review-an-nda", "best-ai-for-lawyers"],
  },
  {
    slug: "how-to-review-an-nda",
    kind: "how-to",
    title: "How to Review an NDA with AI: Checklist and Example",
    h1: "How to review an NDA with AI",
    description: "The terms to check in an NDA, the clauses that cause trouble and the notice US law requires. Includes a checklist, an example and a prompt.",
    line: "A checklist and common problems",
    figure: "nda",
    demo: "nda",
    checked: FIRST,
    next: ["how-to-review-a-contract-with-ai", "best-ai-contract-review-software", "best-ai-for-lawyers"],
  },
  {
    slug: "how-to-write-a-case-chronology",
    kind: "how-to",
    title: "How to Write a Case Chronology with AI: Steps and Example",
    h1: "How to write a case chronology with AI",
    description: "Turn case documents into one dated table with sources, conflicts and gaps. Includes the columns to use, an example and a prompt.",
    line: "Dates, sources, conflicts and gaps",
    figure: "clock",
    demo: "events",
    checked: FIRST,
    next: ["how-to-summarize-a-deposition", "how-to-respond-to-discovery-requests", "best-ai-for-lawyers"],
  },
  {
    slug: "how-to-respond-to-discovery-requests",
    kind: "how-to",
    title: "How to Respond to Discovery Requests with AI",
    h1: "How to respond to discovery requests with AI",
    description: "The federal deadlines, six steps from the request to service, and an example of a specific objection. Includes a prompt and a checklist.",
    line: "Deadlines, objections and drafts",
    figure: "stamp",
    demo: "discovery",
    checked: FIRST,
    next: ["how-to-summarize-a-deposition", "how-to-write-a-case-chronology", "best-ai-for-lawyers"],
  },
  {
    slug: "best-ai-for-lawyers",
    kind: "compare",
    title: "Best AI for Lawyers: 9 Legal AI Tools Compared",
    h1: "The best AI for lawyers",
    description: "Nine legal AI tools compared by the work they suit, their public prices and their trials, with sources. Includes how to test one in an afternoon.",
    line: "Nine legal AI tools",
    figure: "gavel",
    checked: FIRST,
    next: ["best-ai-contract-review-software", "best-deposition-summary-software", "how-to-review-a-contract-with-ai"],
  },
  {
    slug: "best-ai-contract-review-software",
    kind: "compare",
    title: "Best AI Contract Review Software: 7 Tools Compared",
    h1: "The best AI contract review software",
    description: "Seven AI contract review tools for law firms and in-house teams, with public prices, trials and sources. Includes a test for your own contract.",
    line: "Seven tools for contracts",
    figure: "lens",
    checked: FIRST,
    next: ["how-to-review-a-contract-with-ai", "how-to-review-an-nda", "best-ai-for-lawyers"],
  },
  {
    slug: "best-lease-abstraction-software",
    kind: "compare",
    title: "Best Lease Abstraction Software: 5 Tools Compared",
    h1: "The best lease abstraction software",
    description: "Five lease abstraction tools for lawyers, owners and property managers, with prices, sources and the points to check before you choose.",
    line: "Five tools for leases",
    figure: "keys",
    checked: FIRST,
    next: ["how-to-abstract-a-lease", "best-ai-for-lawyers", "best-ai-contract-review-software"],
  },
  {
    slug: "best-deposition-summary-software",
    kind: "compare",
    title: "Best Deposition Summary Software: 5 Tools Compared",
    h1: "The best deposition summary software",
    description: "Five deposition summary tools compared by format, price and fit, with sources. Includes when to pay per summary and how to test a tool.",
    line: "Five tools for testimony",
    figure: "microphone",
    checked: FIRST,
    next: ["how-to-summarize-a-deposition", "how-to-write-a-case-chronology", "best-ai-for-lawyers"],
  },
];

export const guideItem = (slug: string) => GUIDES.find((g) => g.slug === slug);

const dollars = (n: number) => `$${n}`;
// Prices and the trial come from the plans, so a guide can't fall behind the pricing page.
const VALUES: Record<string, string> = {
  "{starter}": dollars(PLANS.starter.pricePerSeat),
  "{firm}": dollars(PLANS.firm.pricePerSeat),
  "{trial}": String(TRIAL_DAYS),
};

export const guideText = (slug: string) =>
  Object.entries(VALUES).reduce((text, [name, value]) => text.replaceAll(name, value), readFileSync(join(process.cwd(), "content/guides", `${slug}.md`), "utf8"));
