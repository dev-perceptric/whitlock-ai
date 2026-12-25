import { Check, Minus } from "lucide-react";
import Link from "next/link";
import { DIFFERENCES, INCLUDED, type Row } from "@/lib/plan-details";
import { PLAN_ORDER, PLANS, type PlanId } from "@/lib/plans";

function Value({ row, plan }: { row: Row; plan: PlanId }) {
  const v = row.values ? row.values[plan] : true;
  if (typeof v === "string") return v;
  return v ? <><Check size={20} aria-hidden /><span className="f-hidden">Included</span></> : <><Minus size={18} aria-hidden /><span className="f-hidden">Not included</span></>;
}

/** Every feature, line by line, under the three plans. */
export function PlanTable() {
  return (
    <table className="q-table">
      <thead>
        <tr>
          <th scope="col"><span className="f-hidden">Feature</span></th>
          {PLAN_ORDER.map((id) => <th scope="col" key={id}><b>{PLANS[id].name}</b><span>${PLANS[id].pricePerSeat}<i> per person</i></span></th>)}
        </tr>
      </thead>
      {[...DIFFERENCES, ...INCLUDED].map((g) => (
        <tbody key={g.name}>
          <tr className="q-group">
            <th scope="rowgroup" colSpan={PLAN_ORDER.length + 1}>
              {g.href ? <Link href={g.href}>{g.name}</Link> : g.name}
              {g.care && <span>{g.care}</span>}
            </th>
          </tr>
          {g.rows.map((r) => (
            <tr key={r.label}>
              <th scope="row">{r.label}<span>{r.note}</span></th>
              {PLAN_ORDER.map((id) => <td key={id} data-off={r.values?.[id] === false || undefined}><Value row={r} plan={id} /></td>)}
            </tr>
          ))}
        </tbody>
      ))}
    </table>
  );
}
