import Link from "next/link";
import type { GuideCard } from "@/lib/guides";
import { Cover } from "./Cover";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });

const KINDS: Record<GuideCard["kind"], string> = { "how-to": "How-to", list: "Software", versus: "Comparison", pricing: "Pricing" };

/** One article: its cover, date, reading time, title and description. The newest one is wide. */
export function BlogCard({ card, wide = false, heading: Heading = "h3" }: { card: GuideCard; wide?: boolean; heading?: "h2" | "h3" }) {
  return (
    <li className={wide ? "b-card b-first" : "b-card"}>
      <Link href={card.href}>
        <Cover {...card} wide={wide} />
        <div>
          <p className="b-meta">{day(card.date)}<span aria-hidden="true">·</span>{card.minutes} min read</p>
          <Heading>{card.h1}</Heading>
          <p>{card.description}</p>
          <p className="b-kind">{card.tools ? `${card.tools} tools` : KINDS[card.kind]}</p>
        </div>
      </Link>
    </li>
  );
}
