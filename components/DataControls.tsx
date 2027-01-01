"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { api, formatDate } from "@/lib/client";
import { confirmBox } from "./Confirm";

type DueMatter = { id: string; name: string; due_at: string; files: number; threads: number; tables: number; spaces: number };
type Retention = { days: number | null; due: DueMatter[]; held: number };
type ExportRow = { id: string; status: "queued" | "ready" | "failed"; size_bytes: number; file_count: number; error: string; created_at: string; expires_at: string | null };

const MB = 1_048_576;
const KB = 1024;

function size(bytes: number): string {
  return bytes >= MB ? `${(bytes / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / KB))} KB`;
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** Hook for a button that calls the API and shows its error. */
function useBusy() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

/** Retention rule and what it will clear. Admins only. */
export function RetentionForm({ initial }: { initial: Retention }) {
  const router = useRouter();
  const [view, setView] = useState(initial);
  const [days, setDays] = useState(initial.days === null ? "" : String(initial.days));
  const [notice, setNotice] = useState("");
  const { busy, error, run } = useBusy();
  const dueNow = view.due.filter((m) => new Date(m.due_at).getTime() <= Date.now());

  const save = () =>
    run(async () => {
      setView(await api<Retention>("/api/org/retention", { method: "PATCH", body: { days: days.trim() === "" ? null : Number(days) } }));
      setNotice("Saved.");
      router.refresh();
    });
  const runNow = async () => {
    if (!(await confirmBox(`Delete everything in ${plural(dueNow.length, "closed matter")} now? This cannot be undone.`, "Delete"))) return;
    run(async () => {
      const r = await api<Retention & { cleared: number }>("/api/org/retention", { method: "POST" });
      setView(r);
      setNotice(`Cleared ${plural(r.cleared, "matter")}. Each deletion is in the audit log.`);
      router.refresh();
    });
  };

  return (
    <div data-testid="retention">
      {error && <div className="alert error">{error}</div>}
      {notice && <div className="alert info">{notice}</div>}
      <p className="muted small">
        Delete everything in a matter a set number of days after it closes. Matters on legal hold are never deleted. Leave it empty to keep everything.
      </p>
      <div className="inline-form">
        <label htmlFor="retention-days">Days after a matter closes</label>
        <input id="retention-days" type="number" min={1} value={days} onChange={(e) => setDays(e.target.value)} placeholder="Keep everything" />
        <button className="btn secondary" onClick={save} disabled={busy}>
          Save
        </button>
      </div>
      {view.days !== null && (
        <>
          <h3 className="sub-head">Due in the next 30 days</h3>
          {view.due.length === 0 && <div className="muted small">Nothing is due.</div>}
          {view.due.length > 0 && (
            <table className="dtable" data-testid="retention-due">
              <tbody>
                {view.due.map((m) => (
                  <tr key={m.id}>
                    <td>{m.name}</td>
                    <td className="dim">{[plural(m.files, "file"), plural(m.threads, "thread"), plural(m.tables, "table"), plural(m.spaces, "Space")].join(" · ")}</td>
                    <td className="dim">{new Date(m.due_at).getTime() <= Date.now() ? "Due now" : formatDate(m.due_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {view.held > 0 && <div className="muted small space-top">{plural(view.held, "matter")} on legal hold will be kept.</div>}
          {dueNow.length > 0 && (
            <button className="btn danger space-top" onClick={runNow} disabled={busy} data-testid="retention-run">
              Delete what is due now
            </button>
          )}
        </>
      )}
    </div>
  );
}

/** Export the firm's data (owners), or one matter (its leads). */
export function ExportPanel({ initial, api: base = "/api/org/exports", matter = false }: { initial: ExportRow[]; api?: string; matter?: boolean }) {
  const [rows, setRows] = useState(initial);
  const { busy, error, run } = useBusy();
  const pending = rows.some((r) => r.status === "queued");

  const start = () =>
    run(async () => {
      const r = await api<{ exports: ExportRow[] }>(base, { method: "POST" });
      setRows(r.exports);
    });
  const refresh = () =>
    run(async () => {
      setRows((await api<{ exports: ExportRow[] }>(base)).exports);
    });

  return (
    <div data-testid="exports">
      {error && <div className="alert error">{error}</div>}
      <p className="muted small">
        {matter
          ? "Get this matter's files, threads, review tables and dates in one zip, for example to send the file to a client or to another firm. It holds what you can open, so other people's private Vaults and threads are left out."
          : "Every file and version, every thread, every review table and the audit log, in one zip."}{" "}
        It lists a fingerprint for each file, so anyone can check that nothing changed. We&apos;ll tell you when it&apos;s ready, and the download works for 24 hours.
      </p>
      <button className="btn secondary" onClick={pending ? refresh : start} disabled={busy} data-testid="export-start">
        {pending ? "Check again" : matter ? "Export matter" : "Export everything"}
      </button>
      {rows.length > 0 && (
        <table className="dtable space-top">
          <tbody>
            {rows.map((r) => {
              const expired = !r.expires_at || new Date(r.expires_at).getTime() < Date.now();
              return (
                <tr key={r.id} data-testid="export-row">
                  <td className="dim">{formatDate(r.created_at)}</td>
                  <td>
                    {r.status === "queued" && "Preparing…"}
                    {r.status === "failed" && <span className="error-text">Failed: {r.error}</span>}
                    {r.status === "ready" && `${plural(r.file_count, "file")} · ${size(r.size_bytes)}`}
                  </td>
                  <td className="num">
                    {r.status === "ready" && !expired && (
                      <a className="btn secondary" href={`${base}/${r.id}`} download data-testid="export-download">
                        Download
                      </a>
                    )}
                    {r.status === "ready" && expired && <span className="dim">Expired</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}

type Found = { what: string; madeAt: string; by: string; files: number };

const HEX = 16;
const BYTE_DIGITS = 2;

async function fingerprint(file: File): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(hash), (b) => b.toString(HEX).padStart(BYTE_DIGITS, "0")).join("");
}

/** Check that a zip is an export from this firm and has not changed since. Admins only. */
export function CheckExport() {
  const input = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<{ name: string; found: Found | null } | null>(null);
  const { busy, error, run } = useBusy();
  const check = (file: File | undefined) => {
    if (!file) return;
    setResult(null);
    void run(async () => {
      const { found } = await api<{ found: Found | null }>("/api/org/exports/check", { body: { hash: await fingerprint(file) } });
      setResult({ name: file.name, found });
    });
  };
  return (
    <div data-testid="check-export">
      {error && <div className="alert error">{error}</div>}
      <p className="muted small">Pick an export zip to see if it still matches the one Whitlock made. The file stays on your computer, and only its fingerprint is sent.</p>
      <input
        ref={input}
        type="file"
        accept=".zip"
        hidden
        data-testid="check-export-file"
        onChange={(e) => {
          check(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <button className="btn secondary" onClick={() => input.current?.click()} disabled={busy}>
        {busy ? "Checking..." : "Check a zip"}
      </button>
      {result?.found && (
        <div className="alert success space-top">
          {result.name} is unchanged. It&apos;s the export of {result.found.what} that {result.found.by} made on {formatDate(result.found.madeAt)}, with {plural(result.found.files, "file")}.
        </div>
      )}
      {result && !result.found && (
        <div className="alert warn space-top">
          {result.name} doesn&apos;t match any export from this firm. It may have been changed or unzipped and zipped again. Exports made before this check was added can&apos;t be matched either.
        </div>
      )}
    </div>
  );
}

/** Close the firm (owner). Shows the undo button while it is closing. */
export function CloseFirm({ firmName, deleteAfter, planPending }: { firmName: string; deleteAfter: string | null; planPending: boolean }) {
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const { busy, error, run } = useBusy();

  const close = () =>
    run(async () => {
      await api("/api/org/close", { method: "POST", body: { name: typed } });
      router.refresh();
    });
  const undo = () =>
    run(async () => {
      await api("/api/org/close", { method: "DELETE" });
      router.refresh();
    });

  // Stripe could not be reached. A job keeps trying, so there is nothing to do here.
  const planNote = planPending && (
    <div className="alert warn" data-testid="close-plan-pending">
      {deleteAfter
        ? "We couldn't reach Stripe to stop your plan from renewing. We'll keep trying, and this note goes away when it's done."
        : "We couldn't reach Stripe to turn your plan's renewal back on. We'll keep trying, and this note goes away when it's done."}
    </div>
  );

  if (deleteAfter) {
    return (
      <div data-testid="close-firm">
        {planNote}
        {error && <div className="alert error">{error}</div>}
        <div className="alert error">
          {firmName} will be deleted for good on {formatDate(deleteAfter)}. Until then everything is read-only. Export your data first if you
          need it.
        </div>
        <button className="btn secondary" onClick={undo} disabled={busy} data-testid="close-undo">
          Keep the firm
        </button>
      </div>
    );
  }
  return (
    <div data-testid="close-firm">
      {planNote}
      {error && <div className="alert error">{error}</div>}
      <p className="muted small">
        Delete the firm and everything in it. Nothing is removed for 30 days, so you can change your mind. After that, all files, threads and
        records are gone for good. Backups age out within another 30 days.
      </p>
      <div className="inline-form">
        <label htmlFor="close-name">Type the firm&apos;s name to confirm</label>
        <input id="close-name" type="text" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={firmName} autoComplete="off" />
        <button className="btn danger" onClick={close} disabled={busy || typed.trim() !== firmName.trim()} data-testid="close-confirm">
          Close firm
        </button>
      </div>
    </div>
  );
}
