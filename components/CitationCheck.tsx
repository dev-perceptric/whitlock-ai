"use client";

import { useState } from "react";
import { ExternalLink, Gavel, X } from "lucide-react";
import { api } from "@/lib/client";

type Support = "supports" | "partly" | "does_not" | "unclear";
type Checked = {
  citation: string;
  claim: string;
  status: "found" | "not_found" | "ambiguous" | "unknown" | "name_mismatch";
  caseName: string;
  url: string;
  date: string;
  support: Support | null;
  reason: string;
  quote: string;
};
type Report = { citations: Checked[]; supportChecked: boolean; note: string };

const ICON_SMALL = 13;
const ICON = 15;
const YEAR_CHARS = 4;

const STATUS: Record<Checked["status"], { label: string; tone: string }> = {
  found: { label: "Found", tone: "green" },
  not_found: { label: "Not found", tone: "red" },
  ambiguous: { label: "More than one case", tone: "amber" },
  unknown: { label: "Could not check", tone: "" },
  name_mismatch: { label: "Name does not match", tone: "red" },
};
const SUPPORT: Record<Support, { label: string; tone: string }> = {
  supports: { label: "Supports the sentence", tone: "green" },
  partly: { label: "Partly supports", tone: "amber" },
  does_not: { label: "Does not support", tone: "red" },
  unclear: { label: "Unclear", tone: "" },
};

/** "Check citations": looks up every case cited in a document or a draft. */
export function CitationCheck({ documentId, text, small = false }: { documentId?: string; text?: string; small?: boolean }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [report, setReport] = useState<Report | null>(null);

  async function run() {
    setOpen(true);
    setBusy(true);
    setError("");
    setReport(null);
    try {
      setReport(await api<Report>("/api/citations/check", { body: documentId ? { documentId } : { text } }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const problems = report?.citations.filter((c) => c.status !== "found" || c.support === "does_not").length ?? 0;

  return (
    <>
      <button className={small ? "btn ghost sm" : "btn secondary"} onClick={run} disabled={busy}>
        <Gavel size={small ? ICON_SMALL : ICON} /> Check citations
      </button>
      {open && (
        <div className="overlay" onMouseDown={() => setOpen(false)}>
          <div className="modal wide" role="dialog" aria-label="Citation check" onMouseDown={(e) => e.stopPropagation()}>
            <div className="row">
              <h3>Citation check</h3>
              <span className="spacer" />
              <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Close">
                <X size={17} />
              </button>
            </div>
            <p className="muted small">Each case citation is looked up in CourtListener. Whitlock checks that the case exists and that its name matches the text.</p>
            {error && <div className="alert error">{error}</div>}
            {busy && (
              <div className="muted small row">
                <span className="spin" /> Looking up citations...
              </div>
            )}
            {report && (
              <>
                <div className="cite-summary" data-testid="cite-summary">
                  {report.citations.length === 0
                    ? "No case citations found."
                    : `${report.citations.length} ${report.citations.length === 1 ? "citation" : "citations"} checked. ${problems ? `${problems} need a look.` : "No problems found."}`}
                </div>
                {report.note && <div className="muted small">{report.note}</div>}
                <div className="cite-list">
                  {report.citations.map((c, i) => (
                    <div className="cite-row" key={`${c.citation}-${i}`} data-status={c.status}>
                      <div className="row">
                        <strong>{c.citation}</strong>
                        <span className={`pill ${STATUS[c.status].tone}`}>{STATUS[c.status].label}</span>
                        {c.support && <span className={`pill ${SUPPORT[c.support].tone}`}>{SUPPORT[c.support].label}</span>}
                      </div>
                      {c.caseName && (
                        <div className="small">
                          {c.url ? (
                            <a className="link" href={c.url} target="_blank" rel="noreferrer">
                              {c.caseName} <ExternalLink size={11} />
                            </a>
                          ) : (
                            c.caseName
                          )}
                          {c.date && <span className="muted"> · {c.date.slice(0, YEAR_CHARS)}</span>}
                        </div>
                      )}
                      <div className="cite-claim">{c.claim}</div>
                      {c.reason && <div className="small">{c.reason}</div>}
                      {c.quote && <blockquote className="cite-quote">{c.quote}</blockquote>}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
