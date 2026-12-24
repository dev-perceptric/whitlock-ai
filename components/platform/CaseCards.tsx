import Link from "next/link";
import { Drawing } from "@/components/Drawing";
import { AREA_ITEMS } from "@/lib/practice-areas";
import { casePath, USE_ITEMS, type UseItem } from "@/lib/use-cases";
import { figureFor } from "@/lib/workflow-figures";

export const CaseList = ({ items }: { items: UseItem[] }) => (
  <ul className="c-cards">
    {items.map((i) => (
      <li key={i.slug}><Link href={casePath(i.slug)}><Drawing figure={figureFor(i.workflow)} /><span><b>{i.name}</b>{i.line}</span></Link></li>
    ))}
  </ul>
);

/** Every use case, by practice area. */
export function CaseCards() {
  return (
    <section className="h-wrap c-all">
      <h2>What’s on your desk?</h2>
      {AREA_ITEMS.map((a) => {
        const items = USE_ITEMS.filter((i) => i.area === a.slug);
        return items.length > 0 && <div key={a.slug} className="p-group"><h3>{a.name}</h3><CaseList items={items} /></div>;
      })}
    </section>
  );
}
