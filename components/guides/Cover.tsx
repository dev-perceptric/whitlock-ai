import { Drawing } from "@/components/Drawing";
import type { GuideCard } from "@/lib/guides";

/** The picture at the top of an article and its card. A wide one has a smaller drawing on each side. */
export function Cover({ kind, figure, beside, wide = false }: Pick<GuideCard, "kind" | "figure" | "beside"> & { wide?: boolean }) {
  const figures = wide ? [beside[0], figure, beside[1]] : [figure];
  return <div className={wide ? "b-cover b-wide" : "b-cover"} data-kind={kind === "how-to" ? kind : "compare"}>{figures.map((f) => <Drawing key={f} figure={f} />)}</div>;
}
