import Link from "next/link";
import { INDUSTRY_ITEMS, industryPath, type IndustrySlug } from "@/lib/industries";
import { AREA_ITEMS, areaPath, type AreaSlug } from "@/lib/practice-areas";
import { PageArt } from "./PageArt";
import type { ProofName } from "./proofs";

/** The example on each practice area's card, here and on the homepage. */
export const AREA_PROOFS: Record<AreaSlug, ProofName> = {
  "personal-injury": "demand",
  litigation: "depo",
  corporate: "consent",
  "real-estate": "abstract",
  employment: "reply",
};

const INDUSTRY_PROOFS: Record<IndustrySlug, ProofName> = {
  energy: "land",
  healthcare: "breach",
  "financial-services": "debt",
  technology: "training",
  manufacturing: "price",
  retail: "sales",
};

type Card = { href: string; name: string; line: string; proof: ProofName };

/** Pages as large cards, each with a page from an example. Five fill two rows as two and three. Six are two even rows. */
function PageCards({ title, cards }: { title: string; cards: Card[] }) {
  return (
    <section className={cards.length === 6 ? "h-wrap p-areas p-six" : "h-wrap p-areas"}>
      <h2 className="f-hidden">{title}</h2>
      <ul>
        {cards.map(({ href, name, line, proof }) => (
          <li key={href}>
            <Link href={href}>
              <PageArt name={proof} />
              <h3>{name}</h3>
              <p>{line}</p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The practice areas as large cards. */
export const AreaCards = () => <PageCards title="Practice areas" cards={AREA_ITEMS.map((a) => ({ href: areaPath(a.slug), name: a.name, line: a.line, proof: AREA_PROOFS[a.slug] }))} />;

/** The industries as large cards. */
export const IndustryCards = () => <PageCards title="Industries" cards={INDUSTRY_ITEMS.map((i) => ({ href: industryPath(i.slug), name: i.name, line: i.line, proof: INDUSTRY_PROOFS[i.slug] }))} />;
