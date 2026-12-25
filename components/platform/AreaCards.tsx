import Link from "next/link";
import type { CSSProperties } from "react";
import { GALLERY } from "@/components/home/gallery";
import { Photo } from "@/components/home/Photo";
import { AREA_ITEMS, areaPath, type AreaSlug } from "@/lib/practice-areas";
import { TEMPLATES } from "@/lib/templates";

const PHOTOS: Record<AreaSlug, keyof typeof GALLERY> = {
  "personal-injury": "doctor",
  litigation: "judge",
  corporate: "handshake",
  "real-estate": "walking",
  employment: "welcome",
};

/** The practice areas as large cards, each with the workflows that come ready to run. */
export function AreaCards() {
  return (
    <section className="h-wrap p-areas">
      <h2>Practice areas</h2>
      <ul>
        {AREA_ITEMS.map((a) => {
          const photo = GALLERY[PHOTOS[a.slug]];
          return (
            <li key={a.slug}>
              <Link href={areaPath(a.slug)}>
                <div style={{ "--down": `${photo.down}%` } as CSSProperties}><Photo src={photo.src} alt="" /></div>
                <h3>{a.name}</h3>
                <p>{a.line}</p>
                <p className="p-has">{TEMPLATES.filter((t) => t.practiceArea === a.area).map((t) => <span key={t.name}>{t.name}</span>)}</p>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
