import Link from "next/link";
import type { CSSProperties } from "react";
import { GALLERY, type PhotoName } from "@/components/home/gallery";
import { Photo } from "@/components/home/Photo";
import { INDUSTRY_ITEMS, industryPath, type IndustrySlug } from "@/lib/industries";
import { AREA_ITEMS, areaPath, type AreaSlug } from "@/lib/practice-areas";

const AREA_PHOTOS: Record<AreaSlug, PhotoName> = {
  "personal-injury": "doctor",
  litigation: "judge",
  corporate: "handshake",
  "real-estate": "walking",
  employment: "welcome",
};

const INDUSTRY_PHOTOS: Record<IndustrySlug, PhotoName> = {
  energy: "turbines",
  healthcare: "clinic",
  "financial-services": "towers",
  technology: "developers",
  manufacturing: "plant",
  retail: "store",
};

type Card = { href: string; name: string; line: string; photo: PhotoName };

/** Pages as large photo cards. Five fill two rows as two and three. Six are two even rows. */
function PhotoCards({ title, cards }: { title: string; cards: Card[] }) {
  return (
    <section className={cards.length === 6 ? "h-wrap p-areas p-six" : "h-wrap p-areas"}>
      <h2 className="f-hidden">{title}</h2>
      <ul>
        {cards.map(({ href, name, line, photo }) => (
          <li key={href}>
            <Link href={href}>
              <div style={{ "--down": `${GALLERY[photo].down}%` } as CSSProperties}><Photo src={GALLERY[photo].src} alt="" /></div>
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
export const AreaCards = () => <PhotoCards title="Practice areas" cards={AREA_ITEMS.map((a) => ({ href: areaPath(a.slug), name: a.name, line: a.line, photo: AREA_PHOTOS[a.slug] }))} />;

/** The industries as large cards. */
export const IndustryCards = () => <PhotoCards title="Industries" cards={INDUSTRY_ITEMS.map((i) => ({ href: industryPath(i.slug), name: i.name, line: i.line, photo: INDUSTRY_PHOTOS[i.slug] }))} />;
