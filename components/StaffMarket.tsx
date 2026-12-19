"use client";

import { useState } from "react";
import { api } from "@/lib/client";

const DEFAULT_PER_TYPE = 80;

/** Staff: see the public contract index and add to it now. */
export function StaffMarket({ counts }: { counts: { contract_type: string; contracts: number }[] }) {
  const [perType, setPerType] = useState(String(DEFAULT_PER_TYPE));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    setNote("");
    try {
      const r = await api<{ perType: number }>("/api/staff/market-index", { body: { perType: Number(perType) } });
      setNote(`Started. Adding up to ${r.perType} public contracts of each type. Reload in a few minutes.`);
    } catch (err) {
      setNote((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="card" data-testid="staff-market">
      <h2>Public contract index</h2>
      <p className="small muted">Contracts companies filed with the SEC (exhibit 10). Used by Compare to market.</p>
      <div className="row">
        {!counts.length && <span className="muted">Nothing indexed yet.</span>}
        {counts.map((c) => (
          <span key={c.contract_type} className="chip" data-testid="market-count">
            {c.contract_type}: {c.contracts}
          </span>
        ))}
      </div>
      <div className="row">
        <label className="small">
          Per type{" "}
          <input type="number" min={1} value={perType} onChange={(e) => setPerType(e.target.value)} className="per-type" aria-label="Contracts per type" />
        </label>
        <button type="button" className="btn secondary" onClick={run} disabled={busy} data-testid="staff-market-run">
          Add public contracts now
        </button>
      </div>
      {note && <p className="small">{note}</p>}
    </div>
  );
}
