"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/client";
import { sourceHref } from "@/lib/links";
import { prettyDate } from "@/lib/when";
import { Markdown } from "./Markdown";
import { Icon, type IconName } from "./Icon";

export type StudioFact = {
  document_id: string;
  filename: string;
  page_no: number | null;
  page_count: number;
  quote: string;
  summary: string;
  event_date: string | null;
  kind: string;
  before: string;
  match: string;
  after: string;
  exact: boolean;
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
  { key: "persuasive", label: "More persuasive" },
  { key: "concise", label: "More concise" },
];

const usd = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
const hasCites = (s: Section) => /\[\d+\]/.test(s.body);
const placeholders = (s: Section) => s.body.match(/\[CONFIRM:[^\]]*\]/gi) ?? [];

/** Each section's state for the list on the left. The Demand section needs no citations. */
function sectionState(s: Section): { icon: IconName; cls: string; label: string } {
  if (s.status === "approved") return { icon: "check", cls: "st-approved", label: "Approved" };
  if (s.status === "empty") return { icon: "circle", cls: "st-empty", label: "Not started" };
  if (!hasCites(s) && s.key !== "demand") return { icon: "alert", cls: "st-uncited", label: "Needs a citation" };
  return { icon: "pen", cls: "st-draft", label: "Draft" };
}

export function DemandStudio(props: {
  matterId: string;
  vaultId: string;
  clientName: string;
  sections: Section[];
  facts: Record<string, StudioFact>;
  factCount: number;
  amount: string | null;
  policyLimit: string | null;
  specials: number;
}) {
  const { matterId, vaultId, sections, facts } = props;
  const router = useRouter();
  const [activeId, setActiveId] = useState(() => sections.find((s) => s.status !== "approved")?.id ?? sections[0]?.id ?? "");
  const [citeN, setCiteN] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [custom, setCustom] = useState(false);
  const [instruction, setInstruction] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [amountEdit, setAmountEdit] = useState(false);
  const [amount, setAmount] = useState(props.amount ?? "");
  const [showCheck, setShowCheck] = useState(false);
  const refs = useRef<Record<string, HTMLElement | null>>({});

  const active = sections.find((s) => s.id === activeId) ?? sections[0];
  const approved = sections.filter((s) => s.status === "approved").length;

  useEffect(() => {
    setEditing(false);
    setCustom(false);
    setText(active?.body ?? "");
    setCiteN(active?.sources.length ? 1 : null);
  }, [active?.id, active?.body, active?.sources.length]);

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

  const draft = (id: string, tone: Tone, note = "") => api(`/api/demand-sections/${id}/draft`, { body: { tone, instruction: note } });

  function select(id: string, scroll = false) {
    setActiveId(id);
    if (scroll) refs.current[id]?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function draftAllEmpty() {
    await work("all", async () => {
      for (const s of sections.filter((x) => x.status === "empty")) {
        setActiveId(s.id);
        await draft(s.id, "standard");
        router.refresh();
      }
    });
  }

  // Pre-send check: the things a lawyer would look for before the letter goes out.
  const checks = useMemo(() => {
    const amountN = Number(String(props.amount ?? "").replace(/[$,]/g, ""));
    const limitN = Number(props.policyLimit ?? 0);
    const cited = Array.from(new Set(sections.flatMap((s) => s.sources))).map((id) => facts[id]).filter(Boolean);
    const loose = cited.filter((f) => !f.exact).length;
    const withPlaceholders = sections.filter((s) => placeholders(s).length);
    const uncited = sections.filter((s) => s.status !== "empty" && s.key !== "demand" && !hasCites(s));
    const empty = sections.filter((s) => s.status === "empty");
    return [
      { ok: !!amountN, text: amountN ? `Demand amount is set at ${usd(amountN)}` : "Set the demand amount at the top" },
      ...(amountN && limitN
        ? [{ ok: amountN <= limitN, text: amountN <= limitN ? "Demand is within the policy limit" : `Demand is above the ${usd(limitN)} policy limit, so it helps to explain why` }]
        : []),
      { ok: !empty.length, text: empty.length ? `${empty.length} ${empty.length === 1 ? "section hasn't" : "sections haven't"} been drafted yet` : "Every section has a draft" },
      { ok: !uncited.length, text: uncited.length ? `Add citations to ${uncited.map((s) => s.title).join(", ")}` : "Every section that states facts cites the records" },
      {
        ok: !withPlaceholders.length,
        text: withPlaceholders.length ? `Fill in the [CONFIRM] notes in ${withPlaceholders.map((s) => s.title).join(", ")}` : "No [CONFIRM] notes left to fill in",
      },
      { ok: !loose, text: loose ? `${loose} cited ${loose === 1 ? "quote doesn't" : "quotes don't"} match the page word for word` : "Every cited quote matches the records word for word" },
      { ok: approved === sections.length, text: approved === sections.length ? "Every section is approved" : `${sections.length - approved} ${sections.length - approved === 1 ? "section is" : "sections are"} waiting for approval` },
    ];
  }, [sections, facts, props.amount, props.policyLimit, approved]);

  if (!active) return null;
  const activeCites = active.sources.map((id, i) => ({ n: i + 1, fact: facts[id] as StudioFact | undefined }));
  const source = citeN ? activeCites[citeN - 1]?.fact : undefined;
  const issues = checks.filter((c) => !c.ok).length;

  return (
    <>
      <span className="page-icon">
        <Icon name="pen" size={40} />
      </span>
      <div className="page-head" style={{ marginBottom: 16 }}>
        <h1>Settlement demand</h1>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn secondary" onClick={() => setShowCheck(!showCheck)}>
            <Icon name="alert" />
            {showCheck ? "Hide pre-send check" : "Run pre-send check"}
          </button>
          <a className="btn" href={`/api/matters/${matterId}/demand/export`}>
            <Icon name="download" />
            Export to Word
          </a>
        </div>
      </div>

      <div className="meta-row">
        <span>
          <Icon name="dollar" />
          Amount{" "}
          {amountEdit ? (
            <>
              <input
                className="amount-input"
                type="text"
                aria-label="Demand amount"
                value={amount}
                placeholder="e.g. 95000"
                autoFocus
                onChange={(e) => setAmount(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && (e.currentTarget.nextElementSibling as HTMLButtonElement)?.click()}
              />
              <button
                className="btn sm"
                disabled={!!busy}
                onClick={() =>
                  work("amount", async () => {
                    await api(`/api/matters/${matterId}/demand`, { method: "PATCH", body: { amount } });
                    setAmountEdit(false);
                  })
                }
              >
                Save
              </button>
            </>
          ) : (
            <>
              <b>{props.amount ? usd(Number(props.amount)) : "Not set"}</b>
              <button className="link-btn" onClick={() => setAmountEdit(true)}>
                {props.amount ? "Change" : "Set amount"}
              </button>
            </>
          )}
        </span>
        <span>
          <Icon name="shield" />
          Policy limit <b>{props.policyLimit ? usd(Number(props.policyLimit)) : "Not set"}</b>
        </span>
        <span>
          <Icon name="cross" />
          Specials <b>{usd(props.specials)}</b>
        </span>
        <span>
          <Icon name="clock" />
          Open for <b>30 days</b>
        </span>
        <span>
          <Icon name="check" />
          <b>
            {approved} of {sections.length}
          </b>{" "}
          sections approved
        </span>
      </div>

      {showCheck && (
        <div className="check-panel">
          <div style={{ fontWeight: 600, marginBottom: 6 }}>
            {issues ? `${issues} ${issues === 1 ? "thing" : "things"} to look at before you send` : "Looks ready to send"}
          </div>
          {checks.map((c) => (
            <div className="check-row" key={c.text}>
              <Icon name={c.ok ? "check" : "alert"} className={c.ok ? "good" : "bad"} />
              <span>{c.text}</span>
            </div>
          ))}
        </div>
      )}

      {props.factCount === 0 && (
        <div className="alert warn" style={{ marginTop: 16 }}>
          The chronology is empty, so drafts won&apos;t have anything to cite yet. Try building it from the{" "}
          <Link href={`/matters/${matterId}`}>case file</Link> first.
        </div>
      )}
      {error && (
        <div className="alert error" style={{ marginTop: 16 }}>
          {error}
        </div>
      )}

      <div className="studio">
        <nav className="studio-nav" aria-label="Letter sections">
          <div className="side-label">Sections</div>
          {sections.map((s) => {
            const st = sectionState(s);
            return (
              <button key={s.id} className={`side-row ${s.id === active.id ? "active" : ""}`} onClick={() => select(s.id, true)} title={st.label}>
                <Icon name={st.icon} className={st.cls} />
                <span className="label-text">{s.title}</span>
              </button>
            );
          })}
          <div className="studio-legend">
            <span><Icon name="check" size={13} className="st-approved" />Approved</span>
            <span><Icon name="pen" size={13} className="st-draft" />Draft</span>
            <span><Icon name="alert" size={13} className="st-uncited" />Needs a citation</span>
            <span><Icon name="circle" size={13} className="st-empty" />Not started</span>
          </div>
          {sections.some((s) => s.status === "empty") && (
            <button className="btn secondary sm" style={{ margin: "16px 8px 0" }} disabled={!!busy} onClick={draftAllEmpty}>
              <Icon name="sparkle" size={14} />
              {busy === "all" ? "Drafting..." : "Draft empty sections"}
            </button>
          )}
        </nav>

        <div className="letter-wrap">
          <div className="letter">
            {sections.map((s, i) => {
              const isActive = s.id === active.id;
              const st = sectionState(s);
              return (
                <section
                  key={s.id}
                  ref={(el) => {
                    refs.current[s.id] = el;
                  }}
                  className={`letter-section ${isActive ? "active" : ""}`}
                >
                  <h3>
                    {i + 1} · {s.title}
                    {s.status === "approved" && <span className="badge green" style={{ fontSize: 11, fontWeight: 500 }}>Approved</span>}
                  </h3>

                  {isActive && s.body && !editing && (
                    <>
                      <div className="floatbar" role="group" aria-label="Rewrite this section">
                        <span className="lead">
                          <Icon name="wand" size={15} />
                          {busy === "tone" ? "Rewriting..." : "Rewrite"}
                        </span>
                        <button className="on" disabled={!!busy} title="Keep the current text">
                          Original
                        </button>
                        {TONES.map((t) => (
                          <button key={t.key} disabled={!!busy} onClick={() => work("tone", () => draft(s.id, t.key))}>
                            {t.label}
                          </button>
                        ))}
                        <button className={custom ? "on" : ""} disabled={!!busy} onClick={() => setCustom(!custom)}>
                          Custom…
                        </button>
                      </div>
                      {custom && (
                        <div className="custom-box">
                          <input
                            type="text"
                            autoFocus
                            aria-label="What should change"
                            value={instruction}
                            onChange={(e) => setInstruction(e.target.value)}
                            placeholder={`e.g. Mention that ${props.clientName.split(" ")[0] || "the client"} missed six weeks of work`}
                          />
                          <button
                            className="btn sm"
                            style={{ height: 38 }}
                            disabled={!!busy || !instruction.trim()}
                            onClick={() =>
                              work("tone", async () => {
                                await draft(s.id, "standard", instruction);
                                setInstruction("");
                                setCustom(false);
                              })
                            }
                          >
                            Rewrite
                          </button>
                        </div>
                      )}
                    </>
                  )}

                  {isActive && editing ? (
                    <>
                      <textarea value={text} onChange={(e) => setText(e.target.value)} aria-label={`${s.title} text`} />
                      <div className="section-actions">
                        <button
                          className="btn sm"
                          disabled={!!busy}
                          onClick={() =>
                            work("save", async () => {
                              await api(`/api/demand-sections/${s.id}`, { method: "PATCH", body: { body: text } });
                              setEditing(false);
                            })
                          }
                        >
                          {busy === "save" ? "Saving..." : "Save edits"}
                        </button>
                        <button className="btn ghost sm" onClick={() => setEditing(false)}>
                          Cancel
                        </button>
                        <span className="small muted" style={{ alignSelf: "center" }}>
                          Citation numbers like [2] stay linked to their sources.
                        </span>
                      </div>
                    </>
                  ) : s.body ? (
                    <div className="body" onClick={() => !isActive && select(s.id)}>
                      <Markdown
                        text={s.body}
                        cite={(n, key) => {
                          const f = facts[s.sources[n - 1]];
                          return (
                            <button
                              key={key}
                              type="button"
                              className={`cite ${isActive && citeN === n ? "on" : ""}`}
                              title={f ? `${f.filename}, page ${f.page_no ?? "?"}` : "This source was removed from the chronology"}
                              onClick={(e) => {
                                e.stopPropagation();
                                select(s.id);
                                setCiteN(n);
                              }}
                            >
                              {f ? `p.${f.page_no ?? "?"}` : "?"}
                            </button>
                          );
                        }}
                      />
                    </div>
                  ) : (
                    <div className="placeholder" onClick={() => select(s.id)}>
                      <span>Not drafted yet. The AI writes it from the chronology and cites each fact it uses.</span>
                      <button
                        className="btn sm"
                        disabled={!!busy}
                        onClick={(e) => {
                          e.stopPropagation();
                          select(s.id);
                          work("draft", () => draft(s.id, "standard"));
                        }}
                      >
                        <Icon name="sparkle" size={14} />
                        {busy === "draft" && isActive ? "Drafting..." : "Draft this section"}
                      </button>
                    </div>
                  )}

                  {isActive && s.body && !editing && (
                    <div className="section-actions">
                      <button className="btn ghost sm" onClick={() => setEditing(true)} disabled={!!busy}>
                        <Icon name="pen" size={14} />
                        Edit text
                      </button>
                      <button className="btn ghost sm" onClick={() => work("tone", () => draft(s.id, "standard"))} disabled={!!busy}>
                        <Icon name="sparkle" size={14} />
                        Redraft
                      </button>
                      {s.status === "approved" ? (
                        <button
                          className="btn ghost sm"
                          disabled={!!busy}
                          onClick={() => work("status", () => api(`/api/demand-sections/${s.id}`, { method: "PATCH", body: { status: "draft" } }))}
                        >
                          Reopen for edits
                        </button>
                      ) : (
                        <button
                          className="btn secondary sm"
                          disabled={!!busy}
                          onClick={() => work("status", () => api(`/api/demand-sections/${s.id}`, { method: "PATCH", body: { status: "approved" } }))}
                        >
                          <Icon name="check" size={14} className="st-approved" />
                          Approve section
                        </button>
                      )}
                      {st.label === "Needs a citation" && (
                        <span className="small" style={{ color: "var(--warn)", alignSelf: "center" }}>
                          No citations yet. Redrafting usually adds them.
                        </span>
                      )}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </div>

        <aside className="source-pane">
          <div className="side-label">
            <Icon name="file" size={14} />
            Source
          </div>
          {source ? (
            <>
              <div className="source-doc">{source.filename}</div>
              <div className="source-page tnum">
                Page {source.page_no ?? "?"} of {source.page_count}
              </div>
              <div className="source-excerpt">
                <div className="head">
                  {source.kind} · {source.event_date ? prettyDate(source.event_date) : "no date"}
                </div>
                {source.before}
                {source.match && <mark>{source.match}</mark>}
                {source.after}
              </div>
              {source.exact ? (
                <div className="match ok">
                  <Icon name="check" size={15} />
                  Matches the record word for word
                </div>
              ) : (
                <div className="match bad">
                  <Icon name="alert" size={15} />
                  Couldn&apos;t find this exact quote on the page, so it&apos;s worth checking
                </div>
              )}
              <a className="small" href={sourceHref(vaultId, source)} target="_blank" rel="noreferrer" style={{ display: "inline-flex", gap: 5, marginTop: 8, alignItems: "center" }}>
                <Icon name="link" size={13} />
                Open the full page
              </a>
            </>
          ) : (
            <p className="muted small" style={{ margin: 0 }}>
              Click a page chip like <span className="cite" style={{ cursor: "default" }}>p.12</span> in the letter, and the record it
              came from shows up here with the quote highlighted.
            </p>
          )}

          <div className="side-label" style={{ padding: "22px 0 6px" }}>
            Citations in this section
          </div>
          {activeCites.length ? (
            <div className="cite-list">
              {activeCites.map(({ n, fact }) => (
                <button key={n} className={`side-row ${citeN === n ? "active" : ""}`} onClick={() => setCiteN(n)}>
                  <Icon name="file" size={15} />
                  <span className="label-text">{fact ? fact.filename : "Removed from chronology"}</span>
                  <span className="pg">p.{fact?.page_no ?? "?"}</span>
                </button>
              ))}
            </div>
          ) : (
            <p className="muted small" style={{ margin: 0 }}>
              {active.body ? "This section doesn't cite any records yet." : "Draft this section to see its citations."}
            </p>
          )}
        </aside>
      </div>
    </>
  );
}
