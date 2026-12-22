"use client";

import { useState } from "react";
import Link from "next/link";
import { BarChart3, ExternalLink } from "lucide-react";
import { api } from "@/lib/client";
import { Panel } from "./Wizard";
import type { Comparison, Distribution } from "@/lib/market";

const POSITION: Record<string, string> = { lower: "Lower than most", usual: "In the usual range", higher: "Higher than most" };
const QUOTE_SHOWN = 220;

/** Compare this contract's terms to public contracts (SEC filings) and to the firm's own contracts. */
export function MarketCompare({ documentId }: { documentId: string }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<Comparison | null>(null);
  const [error, setError] = useState("");
  async function run() {
    setOpen(true);
    setData(null);
    setError("");
    try {
      setData(await api<Comparison>(`/api/documents/${documentId}/market`, { body: {} }));
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <>
      <button type="button" className="btn secondary" onClick={run} data-testid="market-compare">
        <BarChart3 size={15} /> Compare to market
      </button>
      {open && (
        <Panel wide title="Compare to market" onClose={() => setOpen(false)}>
          <div data-testid="market-panel" className="market">
            {error && <div className="alert error">{error}</div>}
            {!data && !error && <p className="muted">Reading the contract and comparing...</p>}
            {data && (
              <>
                <p className="small muted">
                  {data.contractType}. Public numbers come from contracts companies filed with the SEC. Your firm&apos;s numbers come only from Vaults you can see.
                  {!data.publicIndexed && " There is no public index for this kind of contract yet."}
                  {data.firmPending > 0 && ` ${data.firmPending} of your firm's contracts are still being read, so check again later for a fuller picture.`}
                </p>
                {!data.items.length && <p className="muted">No market terms found in this contract.</p>}
                {data.items.map((it) => (
                  <section key={it.clause} className="market-item" data-testid="market-item">
                    <h3>{it.label}</h3>
                    <p>
                      This contract: <b>{it.yours.text}</b>
                    </p>
                    <blockquote className="market-quote">{it.yours.quote.slice(0, QUOTE_SHOWN)}</blockquote>
                    <Spread title="Public contracts" d={it.market} testId="market-public" />
                    <Spread title="Your firm's contracts" d={it.firm} testId="market-firm" />
                  </section>
                ))}
              </>
            )}
          </div>
        </Panel>
      )}
    </>
  );
}

function Spread({ title, d, testId }: { title: string; d: Distribution | null; testId: string }) {
  if (!d) {
    return (
      <div className="market-spread" data-testid={testId}>
        <h4>{title}</h4>
        <p className="small muted">None to compare yet.</p>
      </div>
    );
  }
  return (
    <div className="market-spread" data-testid={testId}>
      <h4>
        {title} {d.position && <span className="pill">{POSITION[d.position]}</span>}
      </h4>
      <p className="small" data-testid={`${testId}-summary`}>
        {d.summary}
      </p>
      {d.buckets.map((b) => (
        <div key={b.text} className="meter-row">
          <div className="meter-head">
            <span>{b.text}</span>
            <span className="muted">
              {b.pct}% · {b.count}
            </span>
          </div>
          <div className="meter">
            <div className="meter-fill" style={{ width: `${b.pct}%` }} />
          </div>
        </div>
      ))}
      <ul className="market-examples">
        {d.examples.map((e) => (
          <li key={e.link} data-testid={`${testId}-example`}>
            {e.link.startsWith("http") ? (
              <a href={e.link} target="_blank" rel="noreferrer" className="link">
                {e.title} <ExternalLink size={12} />
              </a>
            ) : (
              <Link href={e.link} className="link">
                {e.title}
              </Link>
            )}{" "}
            <span className="muted small">
              {e.source} · {e.text}
            </span>
            <div className="small muted market-ex-quote">{e.quote.slice(0, QUOTE_SHOWN)}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}
