import type { ReactNode } from "react";
import type { Move } from "@/components/home/demos/Guide";
import type { PhotoName } from "@/components/home/gallery";
import type { Outcome } from "@/lib/hairline/line";
import type { PlatformSlug } from "@/lib/platform";

import type { ClipName } from "./scenes";

type Step = { title: string; text: string };

/** What a practice-area or use-case page says. It stays at the highest level: one demo, three features, three steps, three questions. */
export type Brief = {
  title: string;
  description: string;
  h1: string;
  lede: string;
  /** Something people need to know before they rely on this. */
  care?: string;
  demo: ReactNode;
  moves: Move[];
  /** The three features that matter most, each with a short scene. The overview pages show their cards instead. */
  does?: [Step & { clip: ClipName }, Step & { clip: ClipName }, Step & { clip: ClipName }];
  how: [Step, Step, Step];
  outcome: Outcome;
  faq: { q: string; a: string }[];
  photo: PhotoName;
};

/** `also` fills the row of links when an area has few use cases of its own. */
export type AreaBrief = Brief & { also?: PlatformSlug[] };

export const PRIVATE = {
  q: "Is client information kept private?",
  a: "Yes. You choose who can open each matter, and your content is not used to train AI models.",
};
