import { Hash } from "lucide-react";
import { TRIAL_DAYS } from "@/lib/plans";
import { TEMPLATES } from "@/lib/templates";
import { Eyebrow } from "./Eyebrow";

// Facts about the product only. Results for customers need proof first (docs/whitlock-facts.md).
const ROWS = [
  { name: "Ready-made workflows", value: String(TEMPLATES.length) },
  { name: "Client files used to train AI models", value: "0" },
  { name: "Years the audit log is kept, at least", value: "7" },
  { name: "Days until data is deleted after a firm closes", value: "30" },
  { name: "Days to try Whitlock free, with no credit card", value: String(TRIAL_DAYS) },
];

/** Large figures on black. */
export function Figures() {
  return (
    <section className="f-dark f-figures">
      <div className="h-wrap">
        <Eyebrow icon={Hash}>In numbers</Eyebrow>
        <h2>Commitments your firm can check.</h2>
        <dl>{ROWS.map((r) => <div key={r.name}><dt>{r.name}</dt><dd>{r.value}</dd></div>)}</dl>
      </div>
    </section>
  );
}
