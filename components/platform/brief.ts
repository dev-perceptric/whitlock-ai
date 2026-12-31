import type { PlatformSlug } from "@/lib/platform";
import type { UseSlug } from "@/lib/use-cases";

import type { ProofName } from "./proofs";

type Step = { title: string; text: string };

/** What a practice-area or use-case page says. It stays at the highest level: one picture, three features, three steps, three questions. */
export type Brief = {
  title: string;
  description: string;
  h1: string;
  lede: string;
  /** Something people need to know before they rely on this. */
  care?: string;
  /** The heading above the three points. */
  doesTitle?: string;
  /** The three features that matter most, each with a finding next to its document. The overview pages show their cards instead. */
  does?: [Step & { clip: ProofName }, Step & { clip: ProofName }, Step & { clip: ProofName }];
  /** The heading above the three steps. */
  steps: string;
  how: [Step, Step, Step];
  faq: { q: string; a: string }[];
  /** The last heading on the page, when the usual one does not suit the reader. */
  closing?: string;
};

/** `also` fills the row of links when an area has few use cases of its own. */
export type AreaBrief = Brief & { also?: PlatformSlug[] };

type Learn = PlatformSlug | UseSlug;
/** `learn` is the row of three links at the end of the page. */
export type LearnBrief = Brief & { learn: [Learn, Learn, Learn] };

export const PRIVATE = {
  q: "Is client information kept private?",
  a: "Yes. You choose who can open each matter, and your content is not used to train AI models.",
};
