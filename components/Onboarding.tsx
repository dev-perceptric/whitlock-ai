"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Archive, ArrowRight, Eye, MessageSquareText, MessagesSquare, Plug, Table2, Trash2, Upload, UserPlus, Workflow, X, type LucideIcon } from "lucide-react";
import { api } from "@/lib/client";
import { confirmBox, noticeBox } from "./Confirm";

export type ChecklistItem = { key: string; title: string; href: string; done: boolean };

const STEP_ICON: Record<string, LucideIcon> = { upload: Upload, ask: MessageSquareText, workflow: Workflow, invite: UserPlus, connect: Plug };

/** Getting-started card on the home page. It lists what is left and drops each part as the firm tries it. */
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
        <span className="gs-bar" role="img" aria-label={`${done} of ${items.length} done`}>
          {items.map((i) => (
            <span key={i.key} className={i.done ? "on" : ""} />
          ))}
        </span>
        <span className="small muted">
          {done} of {items.length}
        </span>
        <span className="spacer" />
        <button className="icon-btn" aria-label="Hide checklist" title="Hide" onClick={hide}>
          <X size={15} />
        </button>
      </div>
      {error && <div className="alert error">{error}</div>}
      <div className="gs-list">
        {items
          .filter((i) => !i.done)
          .map((i) => {
            const Icon = STEP_ICON[i.key] ?? ArrowRight;
            return (
              <Link key={i.key} href={i.href} className="gs-item" data-testid="gs-item">
                <Icon size={15} /> {i.title}
              </Link>
            );
          })}
        {sampleVaultId && (
          <Link href={`/vault/${sampleVaultId}`} className="gs-item" data-testid="gs-sample">
            <Eye size={15} /> Look around the sample Vault
          </Link>
        )}
      </div>
    </div>
  );
}

/** The note at the top of the sample Vault, with links to the finished examples and a delete button. */
export function SampleBanner({ tableHref, threadHref }: { tableHref: string | null; threadHref: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function remove() {
    if (!(await confirmBox("Delete the sample files, table and thread? Anything you added to this Vault stays.", "Delete"))) return;
    setBusy(true);
    try {
      const { kept } = await api<{ kept: number }>("/api/onboarding/sample", { method: "DELETE" });
      if (kept) await noticeBox("The sample is gone. We kept this Vault because it has your own work in it.");
      else router.push("/vault");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="sample-banner" data-testid="sample-banner">
      <Archive size={16} />
      <span className="grow">Sample contracts to try things on.</span>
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
