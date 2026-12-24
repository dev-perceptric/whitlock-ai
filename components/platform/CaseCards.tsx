import Link from "next/link";
import { Drawing } from "@/components/Drawing";
import { areaItem } from "@/lib/practice-areas";
import { casePath, USE_ITEMS, type UseItem } from "@/lib/use-cases";
import { figureFor } from "@/lib/workflow-figures";

/** With `areas`, each card says which practice area it belongs to. */
export const CaseList = ({ items, areas }: { items: UseItem[]; areas?: boolean }) => (
  <ul className="c-cards">
    {items.map((i) => (
      <li key={i.slug}><Link href={casePath(i.slug)}><Drawing figure={figureFor(i.workflow)} /><span>{areas && <i>{areaItem(i.area)?.name}</i>}<b>{i.name}</b>{i.line}</span></Link></li>
    ))}
  </ul>
);

/** Every use case in one grid, so no row is left short. */
export function CaseCards() {
  return (
    <section className="h-wrap c-all">
      <h2>What’s on your desk?</h2>
      <CaseList items={USE_ITEMS} areas />
    </section>
  );
}
