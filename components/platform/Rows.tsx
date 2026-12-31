import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Proof } from "./Proof";
import { PROOFS, type ProofName } from "./proofs";

export type RowItem = { clip: ProofName; title: string; text: string; href?: string };

/** One point to a row: the words on one side, and the finding next to its document on the other. The sides alternate. */
export function Rows({ items }: { items: RowItem[] }) {
  return (
    <div className="w-rows">
      {items.map(({ clip, title, text, href }) => (
        <div className="w-row" key={clip}>
          <div>
            <p className="w-tag">{PROOFS[clip].tag}</p>
            <h3>{title}</h3>
            <p>{text}</p>
            {href && <Link href={href}>Learn more<span className="f-hidden">: {title}</span><ArrowRight size={14} aria-hidden /></Link>}
          </div>
          <Proof name={clip} />
        </div>
      ))}
    </div>
  );
}
