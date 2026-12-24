import { Check, X } from "lucide-react";

const CITED = [
  { name: "Adler v. Finch Supply", note: "Supports the sentence", ok: true },
  { name: "Brandt v. Colley Mills", note: "The name does not match", ok: false },
  { name: "Marlow v. Tate Holdings", note: "Not found", ok: false },
];

/** A citation check on a brief. */
export function CheckDemo() {
  return (
    <div className="w-win c-demo" role="group" aria-label="Example citation check with made-up cases">
      <div className="a-bar"><b>Citation check</b><span>Motion to dismiss.docx</span></div>
      <ul>
        {CITED.map((c) => (
          <li key={c.name} data-bad={!c.ok || undefined}><i>{c.ok ? <Check size={14} aria-hidden /> : <X size={14} aria-hidden />}</i><b>{c.name}</b><span>{c.note}</span></li>
        ))}
      </ul>
    </div>
  );
}
