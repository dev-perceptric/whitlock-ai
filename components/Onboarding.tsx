"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Archive, CheckCircle2, Circle, MessagesSquare, Table2, Trash2, X } from "lucide-react";
import { api } from "@/lib/client";
import { confirmBox } from "./Confirm";

export type ChecklistItem = { key: string; title: string; href: string; done: boolean };

/** Getting-started card on the home page. Ticks off as the firm tries each part. */
export function GettingStarted({ items, sampleVaultId }: { items: ChecklistItem[]; sampleVaultId: string | null }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const done = items.filter((i) => i.done).length;

  async function hide() {
    try {
      await api("/api/onboarding/checklist", { method: "DELETE" });
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="getting-started" data-testid="getting-started">
      <div className="row">
        <h4>Get started</h4>
        <span className="small muted">
          {done} of {items.length} done
        </span>
        <span className="spacer" />
        <button className="icon-btn" aria-label="Hide checklist" title="Hide" onClick={hide}>
          <X size={15} />
        </button>
      </div>
      {error && <div className="alert error">{error}</div>}
      <div className="gs-list">
        {items.map((i) => (
          <Link key={i.key} href={i.href} className={`gs-item ${i.done ? "done" : ""}`} data-testid="gs-item" data-done={i.done ? "1" : "0"}>
            {i.done ? <CheckCircle2 size={16} /> : <Circle size={16} />}
            <span>{i.title}</span>
          </Link>
        ))}
      </div>
      {sampleVaultId && (
        <div className="small muted gs-sample">
          New here? Look around the <Link href={`/vault/${sampleVaultId}`}>sample Vault</Link> first.
        </div>
      )}
    </div>
  );
}

/** The note at the top of the sample Vault, with links to the finished examples and a delete button. */
export function SampleBanner({ tableHref, threadHref }: { tableHref: string | null; threadHref: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function remove() {
    if (!(await confirmBox("Delete the sample Vault and sample thread?", "Delete"))) return;
    setBusy(true);
    try {
      await api("/api/onboarding/sample", { method: "DELETE" });
      router.push("/vault");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="sample-banner" data-testid="sample-banner">
      <Archive size={16} />
      <span className="grow">This is a sample Vault of made-up contracts. Open the finished examples, then delete it when you are ready.</span>
      {tableHref && (
        <Link href={tableHref} className="btn secondary sm" data-testid="sample-table">
          <Table2 size={13} /> Review table
        </Link>
      )}
      {threadHref && (
        <Link href={threadHref} className="btn secondary sm" data-testid="sample-thread">
          <MessagesSquare size={13} /> Thread with citations
        </Link>
      )}
      <button className="btn secondary sm" onClick={remove} disabled={busy} data-testid="sample-delete">
        <Trash2 size={13} /> Delete sample
      </button>
      {error && <div className="alert error">{error}</div>}
    </div>
  );
}
