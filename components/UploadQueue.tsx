"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { CircleAlert, CircleCheck, Copy, RotateCw, X } from "lucide-react";
import { api } from "@/lib/client";
import { sendFile } from "@/lib/send-file";
import type { PickedFile } from "@/lib/pick-files";
import { isLost } from "@/lib/upload-rows";

// Big uploads. Files go straight to storage, four at a time, each with its own
// progress. The server then reads them in the background. A zip is unpacked on
// the server into its files and folders. Failed files can be tried again.


type Target = { id: string; filename: string; folder: string; url: string; direct: boolean; index?: number };
type Status = "waiting" | "uploaded" | "processing" | "ready" | "failed" | "duplicate" | "expanded";
type ServerItem = { id: string; filename: string; folder: string; status: Status; error: string | null; kind: string; document_id: string | null; duplicate: string | null; inside: boolean };
type Batch = { id: string; created_at: string; counts: Record<Status, number>; total: number; items: ServerItem[] };
type Sending = { progress: number; error: string; done: boolean };

const PARALLEL = 4;
const POLL_MS = 2000;
const PERCENT = 100;
const HALVES = 2;
const SHOWN = 8;
const ICON = 14;
const FINAL: Status[] = ["ready", "failed", "duplicate", "expanded"];

const plural = (n: number, one: string, many: string) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

export function UploadQueue({ vaultId, folderId }: { vaultId: string; folderId: string | null }) {
  const router = useRouter();
  const [batches, setBatches] = useState<Batch[]>([]);
  const [sending, setSending] = useState<Record<string, Sending>>({});
  const [refused, setRefused] = useState<{ filename: string; error: string }[]>([]);
  const [error, setError] = useState("");
  const [hidden, setHidden] = useState<string[]>([]);
  const [showAll, setShowAll] = useState(false);
  const files = useRef(new Map<string, File>());
  const lastReady = useRef(0);
  const picker = useRef<HTMLInputElement>(null);
  const picking = useRef<ServerItem | null>(null);

  const refresh = useCallback(async () => {
    const r = await api<{ batches: Batch[] }>(`/api/vaults/${vaultId}/uploads`).catch(() => null);
    if (!r) return;
    setBatches(r.batches);
    const ready = r.batches.reduce((n, b) => n + b.counts.ready + b.counts.duplicate + b.counts.failed, 0);
    if (ready !== lastReady.current) {
      lastReady.current = ready;
      router.refresh();
    }
  }, [vaultId, router]);

  const sendOne = useCallback(async (t: Target) => {
    const file = files.current.get(t.id);
    if (!file) return;
    const set = (patch: Partial<Sending>) => setSending((s) => ({ ...s, [t.id]: { ...(s[t.id] ?? { progress: 0, error: "", done: false }), ...patch } }));
    set({ progress: 0, error: "", done: false });
    const err = await sendFile(t, file, (p) => set({ progress: p }));
    if (err) return set({ error: err });
    try {
      await api(`/api/uploads/items/${t.id}/done`, { body: {} });
      set({ done: true, progress: 1 });
    } catch (e) {
      set({ error: (e as Error).message });
    }
  }, []);

  /** Send targets PARALLEL at a time. */
  const sendAll = useCallback(
    async (targets: Target[]) => {
      const queue = [...targets];
      const worker = async (): Promise<void> => {
        const next = queue.shift();
        if (!next) return;
        await sendOne(next);
        return worker();
      };
      await Promise.all(Array.from({ length: PARALLEL }, worker));
      await refresh();
    },
    [sendOne, refresh],
  );

  const start = useCallback(
    async (picked: PickedFile[]) => {
      setError("");
      setRefused([]);
      try {
        const r = await api<{ batchId: string; items: Target[]; refused: { filename: string; error: string }[] }>(`/api/vaults/${vaultId}/uploads`, {
          body: { folderId, files: picked.map((p) => ({ name: p.file.name, size: p.file.size, path: p.path })) },
        });
        setRefused(r.refused);
        r.items.forEach((t) => {
          const p = t.index === undefined ? undefined : picked[t.index];
          if (p) files.current.set(t.id, p.file);
        });
        await refresh();
        await sendAll(r.items);
      } catch (err) {
        setError((err as Error).message);
      }
    },
    [vaultId, folderId, refresh, sendAll],
  );

  useEffect(() => {
    const onPick = (e: Event) => void start((e as CustomEvent<PickedFile[]>).detail);
    window.addEventListener("wl-upload", onPick);
    return () => window.removeEventListener("wl-upload", onPick);
  }, [start]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const visible = batches.filter((b) => !hidden.includes(b.id));
  const items = visible.flatMap((b) => b.items).filter((i) => i.kind !== "zip" || i.status !== "expanded");
  const lost = items.filter((i) => isLost(i, (id) => files.current.has(id)));
  const sendingNow = Object.values(sending).some((s) => !s.done && !s.error);
  const busy = items.some((i) => !FINAL.includes(i.status) && !lost.includes(i)) || sendingNow;

  // Leaving or reloading the page stops files that are still being sent, so ask first.
  useEffect(() => {
    if (!sendingNow) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [sendingNow]);

  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => void refresh(), POLL_MS);
    return () => clearInterval(t);
  }, [busy, refresh]);

  async function retry(item: ServerItem) {
    try {
      const r = await api<{ target: Target | null }>(`/api/uploads/items/${item.id}/retry`, { body: {} });
      if (r.target && files.current.has(item.id)) await sendOne(r.target);
      else if (r.target) setError(`Choose ${item.filename} again to send it.`);
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  function choose(item: ServerItem) {
    picking.current = item;
    picker.current?.click();
  }

  async function onChosen(file: File | undefined) {
    const item = picking.current;
    if (!file || !item) return;
    if (file.name !== item.filename) return setError(`That file is called ${file.name}. Please choose ${item.filename}, or upload the other file on its own.`);
    setError("");
    files.current.set(item.id, file);
    await retry(item);
  }

  const failedItems = items.filter((i) => i.status === "failed" || (i.status === "waiting" && sending[i.id]?.error));
  async function retryAll() {
    await failedItems.reduce(async (prev, i) => {
      await prev;
      await retry(i);
    }, Promise.resolve());
  }

  if (!visible.length && !error && !refused.length) return null;

  const count = (s: Status) => items.filter((i) => i.status === s).length;
  const ready = count("ready");
  const dupes = count("duplicate");
  const failed = failedItems.length;
  const total = items.length - lost.length;
  const finished = ready + dupes + count("failed");
  const sentBytes = items.filter((i) => !lost.includes(i)).reduce((n, i) => n + (sending[i.id]?.done || i.status !== "waiting" ? 1 : (sending[i.id]?.progress ?? 0)), 0);
  // Half the bar is sending, half is reading on the server.
  const pct = total ? Math.round(((sentBytes + finished) / (HALVES * total)) * PERCENT) : 0;
  const order = (i: ServerItem) => ["failed", "waiting", "uploaded", "processing", "duplicate", "ready"].indexOf(i.status);
  const sorted = [...items].sort((a, b) => order(a) - order(b));
  const list = showAll ? sorted : sorted.slice(0, SHOWN);

  return (
    <div className="upq" data-testid="upload-queue" aria-live="polite">
      <div className="upq-head">
        <strong data-testid="upload-summary">
          {busy ? `Uploading ${plural(total, "file", "files")}` : `Uploaded ${plural(ready, "file", "files")}`}
          {" · "}
          {plural(finished, "done", "done")}
          {dupes > 0 && ` · ${plural(dupes, "duplicate skipped", "duplicates skipped")}`}
          {failed > 0 && ` · ${failed} failed`}
          {lost.length > 0 && ` · ${lost.length} not sent`}
        </strong>
        <span className="spacer" />
        {failed > 0 && (
          <button className="btn secondary sm" onClick={retryAll}>
            <RotateCw size={ICON} /> Retry failed
          </button>
        )}
        {!busy && (
          <button className="icon-btn" aria-label="Hide upload list" onClick={() => setHidden(batches.map((b) => b.id))}>
            <X size={ICON} />
          </button>
        )}
      </div>
      {busy && (
        <div className="upq-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={PERCENT}>
          <span style={{ width: `${pct}%` }} />
        </div>
      )}
      {error && <div className="alert error">{error}</div>}
      <input
        ref={picker}
        type="file"
        hidden
        aria-hidden
        tabIndex={-1}
        onChange={(e) => {
          void onChosen(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {refused.length > 0 && (
        <div className="small warn-text">
          Not uploaded: {refused.slice(0, SHOWN).map((r) => `${r.filename} (${r.error})`).join("; ")}
          {refused.length > SHOWN && ` and ${refused.length - SHOWN} more`}
        </div>
      )}
      <ul className="upq-list">
        {list.map((i) => {
          const s = sending[i.id];
          const err = i.error || s?.error;
          const gone = lost.includes(i);
          return (
            <li key={i.id} data-status={i.status} className="upq-row">
              <span className="upq-name" title={i.folder ? `${i.folder}/${i.filename}` : i.filename}>
                {i.folder && <span className="muted">{i.folder}/</span>}
                {i.filename}
              </span>
              {gone && (
                <>
                  <span className="small warn-text">
                    <CircleAlert size={12} /> Not sent. Choose it again to send it.
                  </span>
                  <button className="btn ghost sm" onClick={() => choose(i)}>
                    Choose file
                  </button>
                </>
              )}
              {i.status === "waiting" && !err && !gone && <span className="small muted">{Math.round((s?.progress ?? 0) * PERCENT)}%</span>}
              {(i.status === "uploaded" || i.status === "processing") && <span className="small muted">{i.kind === "zip" ? "Unpacking..." : "Reading..."}</span>}
              {i.status === "ready" && <CircleCheck size={ICON} className="ok" aria-label="Done" />}
              {i.status === "duplicate" && (
                <span className="small muted">
                  <Copy size={12} /> Same as {i.duplicate ?? "a file already here"}
                </span>
              )}
              {err && !gone && (
                <>
                  <span className="small warn-text">
                    <CircleAlert size={12} /> {err}
                  </span>
                  <button className="btn ghost sm" onClick={() => retry(i)}>
                    Retry
                  </button>
                </>
              )}
            </li>
          );
        })}
      </ul>
      {sorted.length > SHOWN && (
        <button className="btn ghost sm" onClick={() => setShowAll((v) => !v)}>
          {showAll ? "Show less" : `Show all ${sorted.length.toLocaleString("en-US")}`}
        </button>
      )}
    </div>
  );
}
