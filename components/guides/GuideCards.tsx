import Link from "next/link";
import { Drawing } from "@/components/Drawing";
import { guidePath, type Guide } from "@/lib/guides";

const FOUR = 4;

/** Guides in even rows: four across when there are four, otherwise three. */
export function GuideCards({ title, guides }: { title: string; guides: Guide[] }) {
  return (
    <section className="h-wrap p-related">
      <h2>{title}</h2>
      <ul className={guides.length === FOUR ? "p-cards p-tools" : "p-cards p-trio"}>
        {guides.map((g) => <li key={g.slug}><Link href={guidePath(g.slug)}><Drawing figure={g.figure} flush /><b>{g.h1}</b><span>{g.line}</span></Link></li>)}
      </ul>
    </section>
  );
}
