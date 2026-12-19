"use client";

import Link from "next/link";
import { useState } from "react";
import { ExternalLink, Gavel, RefreshCw, Trash2 } from "lucide-react";
import { api } from "@/lib/client";
import { useAction } from "./Matters";

type Entry = { id: string; entry_number: number | null; filed_on: string | null; description: string; document_id: string | null; filename: string | null };
export type DocketItem = {
  id: string;
  vault_id: string;
  vault: string;
  court: string;
  docket_number: string;
  case_name: string;
  url: string;
  last_checked_at: string | null;
  last_error: string | null;
  entries: Entry[];
};

const WHEN: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" };
const DAY: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" };
const DESC_SHOWN = 160;

/** Federal cases linked to this matter. New filings and their free documents come in a few times a day. */
export function Dockets({ matterId, dockets, vaults, canLink }: { matterId: string; dockets: DocketItem[]; vaults: { id: string; name: string }[]; canLink: boolean }) {
  const [docket, setDocket] = useState("");
  const [vaultId, setVaultId] = useState(vaults[0]?.id ?? "");
  const { busy, error, run } = useAction();
  const link = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await api(`/api/matters/${matterId}/dockets`, { body: { docket, vaultId } });
      setDocket("");
    });
  };
  return (
    <div className="card" id="dockets" data-testid="dockets">
      <div className="card-head">
        <h2>Court dockets</h2>
      </div>
      <p className="small muted">Link a federal case on CourtListener. New filings, and their free documents, are added to a Vault, and the matter&apos;s team gets a notice.</p>
      {error && <div className="alert error">{error}</div>}
      {dockets.map((d) => (
        <div key={d.id} className="docket" data-testid="docket">
          <div className="row">
            <Gavel size={15} />
            <b>{d.case_name}</b>
            <span className="muted small">
              {[d.court.toUpperCase(), d.docket_number].filter(Boolean).join(" · ")} · into{" "}
              <Link href={`/vault/${d.vault_id}`}>{d.vault}</Link>
            </span>
            <span className="spacer" />
            {d.url && (
              <a href={d.url} target="_blank" rel="noreferrer" className="btn ghost sm" aria-label="Open on CourtListener">
                <ExternalLink size={14} />
              </a>
            )}
            <button type="button" className="btn ghost sm" disabled={busy} onClick={() => void run(async () => void (await api(`/api/docket-links/${d.id}/check`, { body: {} })))} data-testid="docket-check">
              <RefreshCw size={14} /> Check now
            </button>
            <button
              type="button"
              className="btn ghost sm"
              aria-label={`Remove ${d.case_name}`}
              onClick={() => window.confirm(`Stop following ${d.case_name}? Files already added stay in the Vault.`) && void run(async () => void (await api(`/api/docket-links/${d.id}`, { method: "DELETE" })))}
            >
              <Trash2 size={14} />
            </button>
          </div>
          <div className="small muted">
            {d.last_checked_at ? `Checked ${new Date(d.last_checked_at).toLocaleString("en-US", WHEN)}` : "Not checked yet"}
            {d.last_error && <span className="error-text"> · {d.last_error}</span>}
          </div>
          {d.entries.length > 0 && (
            <ul className="docket-entries">
              {d.entries.map((e) => (
                <li key={e.id} data-testid="docket-entry">
                  <span className="muted">{e.filed_on ? new Date(`${e.filed_on}T00:00:00Z`).toLocaleDateString("en-US", DAY) : ""}</span> {e.entry_number !== null && <b>No. {e.entry_number}</b>}{" "}
                  {e.description.slice(0, DESC_SHOWN)}
                  {e.document_id && (
                    <>
                      {" · "}
                      <Link href={`/vault/${d.vault_id}/documents/${e.document_id}`} data-testid="docket-doc">
                        {e.filename}
                      </Link>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
      {canLink &&
        (vaults.length === 0 ? (
          <p className="small muted">Make a Vault under this matter first, to hold the filings.</p>
        ) : (
          <form onSubmit={link} className="row" data-testid="docket-form">
            <input type="text" value={docket} onChange={(e) => setDocket(e.target.value)} placeholder="https://www.courtlistener.com/docket/..." aria-label="CourtListener docket link" required className="grow" />
            <select className="docket-vault" value={vaultId} onChange={(e) => setVaultId(e.target.value)} aria-label="Vault for filings">
              {vaults.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
            <button type="submit" className="btn" disabled={busy}>
              {busy ? "Linking..." : "Link docket"}
            </button>
          </form>
        ))}
    </div>
  );
}
