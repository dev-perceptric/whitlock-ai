import { ArrowRight, ArrowUpRight, BookOpen } from "lucide-react";
import Link from "next/link";
import { Cover } from "@/components/guides/Cover";
import "@/components/guides/guides.css";
import { guideCard, GUIDES_PATH, liveGuides } from "@/lib/guides";
import { Eyebrow } from "./Eyebrow";

const SHOWN = 3;

/** The newest articles: one large, two beside it. */
export function Reading() {
  const cards = liveGuides().slice(0, SHOWN).map(guideCard);
  if (cards.length < SHOWN) return null;
  return (
    <section className="h-wrap f-reading">
      <Eyebrow icon={BookOpen}>Blog</Eyebrow>
      <h2>Guides for common legal work.</h2>
      <ul>
        {cards.map((c, i) => (
          <li key={c.href}>
            <Link href={c.href}>
              <Cover {...c} wide={i === 0} />
              <div><h3>{c.h1}</h3><span>Read article<ArrowRight size={14} aria-hidden /></span></div>
            </Link>
          </li>
        ))}
      </ul>
      <Link href={GUIDES_PATH} className="h-btn plain small">View all<ArrowUpRight size={14} aria-hidden /></Link>
    </section>
  );
}
