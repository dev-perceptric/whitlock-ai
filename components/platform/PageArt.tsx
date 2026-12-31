import { FileText } from "lucide-react";
import { Page } from "./Proof";
import { PROOFS, type Proof, type ProofName } from "./proofs";

/** A small picture for a card: the first page of an example with its passage marked. The card's own text says the rest. */
export function PageArt({ name }: { name: ProofName }) {
  const { docs, items }: Proof = PROOFS[name];
  return (
    <div className="w-art" aria-hidden="true">
      <div>
        <p className="w-bar"><FileText size={14} /><b>{docs[0].file}</b><span>{docs[0].where}</span></p>
        <Page doc={docs[0]} n={1} />
      </div>
      <p className="w-tip"><b>{items[0].say}</b>{items[0].end && <span>{items[0].end}</span>}</p>
    </div>
  );
}
