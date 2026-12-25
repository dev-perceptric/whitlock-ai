import { Plus } from "lucide-react";

/** Questions that open one at a time or all together. */
export function Faq({ items, open = false }: { items: { q: string; a: string }[]; open?: boolean }) {
  return items.map((f, i) => (
    <details key={f.q} open={open && i === 0}>
      <summary>{f.q}<Plus size={20} aria-hidden /></summary>
      <p>{f.a}</p>
    </details>
  ));
}
