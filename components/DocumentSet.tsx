"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FilePlus2 } from "lucide-react";
import { api } from "@/lib/client";
import { useAction } from "./Matters";

/** On a term sheet: draft the purchase agreement, disclosure schedules, officer's certificate and board consent. */
export function DocumentSetButton({ documentId, vaultId, existing }: { documentId: string; vaultId: string; existing: { id: string; status: string }[] }) {
  const router = useRouter();
  const { busy, error, run } = useAction();
  const start = () =>
    run(async () => {
      const r = await api<{ setId: string }>(`/api/vaults/${vaultId}/document-sets`, { body: { termSheetId: documentId } });
      router.push(`/vault/${vaultId}/sets/${r.setId}`);
    });
  const last = existing[0];
  return (
    <>
      {last && (
        <Link className="btn secondary" href={`/vault/${vaultId}/sets/${last.id}`} data-testid="set-open">
          <FilePlus2 size={15} /> Document set
        </Link>
      )}
      <button type="button" className="btn secondary" onClick={start} disabled={busy} aria-busy={busy} data-testid="set-start" title="For term sheets">
        <FilePlus2 size={15} /> {busy ? "Starting..." : last ? "Draft again" : "Draft document set"}
      </button>
      {error && <span className="error-text small">{error}</span>}
    </>
  );
}
