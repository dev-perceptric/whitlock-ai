import Link from "next/link";
import { Drawing } from "@/components/Drawing";
import { areaItem } from "@/lib/practice-areas";
import { casePath, USE_ITEMS } from "@/lib/use-cases";
import { figureFor } from "@/lib/workflow-figures";

/** Every use case in one grid, so no row is left short. */
export function CaseCards() {
  return (
    <section className="h-wrap c-all">
      <h2 className="f-hidden">All use cases</h2>
      <ul className="c-cards">
        {USE_ITEMS.map((i) => (
          <li key={i.slug}><Link href={casePath(i.slug)}><Drawing figure={figureFor(i.workflow)} /><span><i>{areaItem(i.area)?.name}</i><b>{i.name}</b>{i.line}</span></Link></li>
        ))}
      </ul>
    </section>
  );
}
