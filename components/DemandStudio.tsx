"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/client";
import { sourceHref } from "@/lib/links";
import { Markdown } from "./Markdown";
import { Icon } from "./Icon";

export type StudioFact = {
  document_id: string;
  filename: string;
  page_no: number | null;
  quote: string;
  summary: string;
  event_date: string | null;
  provider: string;
  kind: string;
};

type Section = {
  id: string;
  key: string;
  title: string;
  body: string;
  sources: string[];
  status: "empty" | "draft" | "approved";
  updated_at: string;
};

type Tone = "standard" | "persuasive" | "concise";

const TONES: { key: Tone; label: string }[] = [
  { key: "standard", label: "Standard" },
  { key: "persuasive", label: "More persuasive" },
  { key: "concise", label: "More concise" },
];

const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function DemandStudio(props: {
  matterId: string;
  vaultId: string;
  sections: Section[];
  facts: Record<string, StudioFact>;
  factCount: number;
  amount: string | null;
  policyLimit: string | null;
  specials: number;
}) {
  const { matterId, vaultId, sections, facts } = props;
  const router = useRouter();
  const [activeId, setActiveId] = useState(sections[0]?.id ?? "");
  const [tone, setTone] = useState<Tone>("standard");
  const [instruction, setInstruction] = useState("");
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [cite, setCite] = useState<number | null>(null);
  const [amount, setAmount] = useState(props.amount ?? "");

  const section = sections.find((s) => s.id === activeId) ?? sections[0];
  const approved = sections.filter((s) => s.status === "approved").length;

  useEffect(() => {
    setEditing(false);
    setCite(null);
    setText(section?.body ?? "");
  }, [section?.id, section?.body]);

  async function work(label: string, fn: () => Promise<unknown>) {
    setBusy(label);
    setError("");
    try {
      await fn();
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }

  const draft = (id: string, withInstruction: boolean) =>
    api(`/api/demand-sections/${id}/draft`, { body: { tone, instruction: withInstruction ? instruction : "" } });

  async function draftAllEmpty() {
    await work("all", async () => {
      for (const s of sections.filter((x) => x.status === "empty")) {
        setActiveId(s.id);
        await draft(s.id, false);
        router.refresh();
      }
    });
  }

  if (!section) return null;
  const cited = section.sources.map((id, i) => ({ n: i + 1, id, fact: facts[id] }));

  return (
    <>
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="row" style={{ gap: 18, alignItems: "flex-end" }}>
          <div style={{ width: 210 }}>
            <label htmlFor="demand-amount">Demand amount</label>
            <div className="row" style={{ flexWrap: "nowrap", gap: 6 }}>
              <input id="demand-amount" type="text" value={amount} placeholder="e.g. 95000" onChange={(e) => setAmount(e.target.value)} />
              <button
                className="btn secondary sm"
                disabled={!!busy}
                onClick={() => work("amount", () => api(`/api/matters/${matterId}/demand`, { method: "PATCH", body: { amount } }))}
              >
                Save
              </button>
            </div>
          </div>
          <div className="small">
            <div className="muted">Medical specials</div>
            <strong>{usd(props.specials)}</strong>
          </div>
          <div className="small">
            <div className="muted">Policy limit</div>
            <strong>{props.policyLimit ? usd(Number(props.policyLimit)) : "Not set"}</strong>
          </div>
          <div className="spacer" />
          <div style={{ minWidth: 180 }}>
            <div className="small muted" style={{ marginBottom: 4 }}>
              {approved} of {sections.length} sections approved
            </div>
            <div className="progress">
              <span style={{ width: `${(approved / sections.length) * 100}%` }} />
            </div>
          </div>
          <button className="btn secondary" disabled={!!busy || !sections.some((s) => s.status === "empty")} onClick={draftAllEmpty}>
            <Icon name="sparkle" />
            {busy === "all" ? "Drafting..." : "Draft empty sections"}
          </button>
          <a className="btn" href={`/api/matters/${matterId}/demand/export`}>
            <Icon name="download" />
            Download .doc
          </a>
        </div>
        {props.factCount === 0 && (
          <div className="alert warn" style={{ margin: "14px 0 0" }}>
            The chronology is empty, so drafts won&apos;t have anything to cite yet. Try building it from the{" "}
            <Link href={`/matters/${matterId}`}>case file</Link> first.
          </div>
        )}
      </div>

      {error && <div className="alert error">{error}</div>}

      <div className="studio">
        <nav className="studio-nav" aria-label="Letter sections">
          {sections.map((s, i) => (
            <button key={s.id} className={s.id === section.id ? "active" : ""} onClick={() => setActiveId(s.id)}>
              <span className={`dot ${s.status}`} title={s.status} />
              <span>
                {i + 1}. {s.title}
              </span>
            </button>
          ))}
          <div className="small muted" style={{ padding: "12px 10px 0", lineHeight: 1.8 }}>
            <div><span className="dot" style={{ display: "inline-block", marginRight: 6 }} />Not started</div>
            <div><span className="dot draft" style={{ display: "inline-block", marginRight: 6 }} />Draft</div>
            <div><span className="dot approved" style={{ display: "inline-block", marginRight: 6 }} />Approved</div>
          </div>
        </nav>

        <section>
          <div className="toolbar">
            <h2 style={{ marginRight: "auto" }}>{section.title}</h2>
            <div className="seg" role="group" aria-label="Tone">
              {TONES.map((t) => (
                <button key={t.key} className={tone === t.key ? "on" : ""} onClick={() => setTone(t.key)}>
                  {t.label}
                </button>
              ))}
            </div>
            <button className="btn" disabled={!!busy} onClick={() => work("draft", () => draft(section.id, false))}>
              <Icon name="sparkle" />
              {busy === "draft" ? "Drafting..." : section.body ? "Redraft" : "Draft"}
            </button>
          </div>

          <div className="letter">
            {editing ? (
              <textarea value={text} onChange={(e) => setText(e.target.value)} aria-label="Section text" />
            ) : section.body ? (
              <Markdown
                text={section.body}
                cite={(n, key) => (
                  <button
                    key={key}
                    type="button"
                    className={`cite ${cite === n ? "on" : ""}`}
                    style={{ border: 0, cursor: "pointer" }}
                    onClick={() => setCite(cite === n ? null : n)}
                    title={cited[n - 1]?.fact ? `${cited[n - 1].fact!.filename}, page ${cited[n - 1].fact!.page_no ?? "?"}` : "Source removed"}
                  >
                    {n}
                  </button>
                )}
              />
            ) : (
              <div className="muted" style={{ fontFamily: "var(--sans)", fontSize: 14 }}>
                Nothing here yet. Choose a tone and press Draft, and the AI will write this section from the chronology, citing
                each fact it uses.
              </div>
            )}
          </div>

          <div className="toolbar" style={{ marginTop: 12 }}>
            {editing ? (
              <>
                <button
                  className="btn"
                  disabled={!!busy}
                  onClick={() =>
                    work("save", async () => {
                      await api(`/api/demand-sections/${section.id}`, { method: "PATCH", body: { body: text } });
                      setEditing(false);
                    })
                  }
                >
                  {busy === "save" ? "Saving..." : "Save edits"}
                </button>
                <button className="btn ghost" onClick={() => { setEditing(false); setText(section.body); }}>
                  Cancel
                </button>
              </>
            ) : (
              <>
                <button className="btn secondary" onClick={() => setEditing(true)} disabled={!!busy}>
                  <Icon name="pen" />
                  Edit text
                </button>
                {section.body &&
                  (section.status === "approved" ? (
                    <button
                      className="btn secondary"
                      disabled={!!busy}
                      onClick={() => work("status", () => api(`/api/demand-sections/${section.id}`, { method: "PATCH", body: { status: "draft" } }))}
                    >
                      Reopen for edits
                    </button>
                  ) : (
                    <button
                      className="btn secondary"
                      disabled={!!busy}
                      onClick={() => work("status", () => api(`/api/demand-sections/${section.id}`, { method: "PATCH", body: { status: "approved" } }))}
                    >
                      <Icon name="check" />
                      Approve section
                    </button>
                  ))}
              </>
            )}
          </div>

          {section.body && !editing && (
            <div className="card" style={{ marginTop: 8 }}>
              <label htmlFor="instruction">Ask for a change</label>
              <div className="row" style={{ flexWrap: "nowrap" }}>
                <input
                  id="instruction"
                  type="text"
                  value={instruction}
                  onChange={(e) => setInstruction(e.target.value)}
                  placeholder="e.g. Mention that she missed six weeks of work as a dental hygienist"
                />
                <button
                  className="btn secondary"
                  disabled={!!busy || !instruction.trim()}
                  onClick={() => work("revise", async () => { await draft(section.id, true); setInstruction(""); })}
                >
                  {busy === "revise" ? "Revising..." : "Revise"}
                </button>
              </div>
              <div className="hint">The AI rewrites this section with your note in mind and keeps citing the records.</div>
            </div>
          )}
        </section>

        <aside className="studio-side">
          <h3 style={{ marginBottom: 10 }}>Sources</h3>
          {cited.length ? (
            <div className="stack" style={{ gap: 8 }}>
              {cited.map(({ n, fact }) => (
                <div key={n} className={`source-card ${cite === n ? "on" : ""}`}>
                  <div className="meta">
                    <span className="cite">{n}</span>
                    <span>{fact ? `${fact.event_date ?? "Undated"} · ${fact.kind}` : "Removed from chronology"}</span>
                  </div>
                  {fact && (
                    <>
                      <div>{fact.summary}</div>
                      {fact.quote && <div className="quote">“{fact.quote}”</div>}
                      <a className="small" href={sourceHref(vaultId, fact)} target="_blank" rel="noreferrer" style={{ display: "inline-block", marginTop: 6 }}>
                        <Icon name="link" size={13} /> {fact.filename}, page {fact.page_no ?? "?"}
                      </a>
                    </>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="muted small">When this section has a draft, each fact it cites shows up here with its quote and a link to the page.</p>
          )}
        </aside>
      </div>
    </>
  );
}
