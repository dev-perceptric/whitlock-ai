import { Check } from "lucide-react";
import Link from "next/link";
import { Drawing } from "@/components/Drawing";
import { INCLUDED } from "@/lib/plan-details";

/** Everything the plans have in common, a card for each part of Whitlock. */
export function Included() {
  return (
    <ul className="q-all">
      {INCLUDED.map((g) => (
        <li key={g.name}>
          {g.figure && <Drawing figure={g.figure} flush />}
          <h4>{g.href ? <Link href={g.href}>{g.name}</Link> : g.name}</h4>
          <ul>{g.rows.map((r) => <li key={r.label}><Check size={17} aria-hidden />{r.label}</li>)}</ul>
          {g.care && <p>{g.care}</p>}
        </li>
      ))}
    </ul>
  );
}
