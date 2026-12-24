"use client";

import { Check, Download, PenLine } from "lucide-react";
import { useState } from "react";
import { Typed } from "./Typed";

const LAYOUTS = ["Plain", "Standard court paper", "California"] as const;
const OLD = "Plaintiff has good evidence.";
const NEW = "Two witnesses saw the light turn red.";
const FIRST_LINE = 8;

/** The California page, one entry to a numbered line. */
const pleading = (last: string): string[] => ["SUPERIOR COURT OF THE STATE OF CALIFORNIA", "COUNTY OF LOS ANGELES", "", "MARIA REYES,", "          Plaintiff,", "     v.", "HARBOR LANE FREIGHT LLC,", "          Defendant.", "", "     The complaint states a claim for negligence.", last, "The motion should be denied."];

/** A draft to fix on the page, then lay out for a court. */
export function DraftDemo() {
  const [fixed, setFixed] = useState(false);
  const [layout, setLayout] = useState(0);
  const [saved, setSaved] = useState(false);
  const change = (fn: () => void) => {
    setSaved(false);
    fn();
  };
  const line = fixed ? NEW : OLD;
  return (
    <div className="w-win q-demo" role="group" aria-label="Example draft for a made-up case">
      <div className="q-bar">
        <button type="button" className="q-fix" aria-pressed={fixed} onClick={() => change(() => setFixed(!fixed))}><PenLine size={16} aria-hidden /> {fixed ? "Undo the edit" : "Edit the weak line"}</button>
        <div role="group" aria-label="Layout">
          {LAYOUTS.map((l, i) => <button key={l} type="button" aria-pressed={i === layout} onClick={() => change(() => setLayout(i))}>{l}</button>)}
        </div>
        <button type="button" className="q-go" onClick={() => setSaved(true)}>{saved ? <Check size={16} aria-hidden /> : <Download size={16} aria-hidden />} {saved ? "Downloaded" : "Word file"}</button>
      </div>
      <div className="q-desk" aria-live="polite">
        {layout === 2 ? (
          <ol className="k-plead" start={FIRST_LINE} key="ca">
            {pleading(line).map((t, i) => <li key={i} data-mid={i < 2 || undefined}><span>{t}</span></li>)}
          </ol>
        ) : (
          <div className="q-paper" data-court={layout === 1 || undefined} key={layout}>
            {layout === 1 && (
              <>
                <p className="q-court">UNITED STATES DISTRICT COURT</p>
                <div className="q-caption"><p>MARIA REYES,<br />Plaintiff,<br />v.<br />HARBOR LANE FREIGHT LLC,<br />Defendant.</p><p>Case No. 27-cv-00000</p></div>
              </>
            )}
            <h4>Opposition to Motion to Dismiss</h4>
            <p>The complaint states a claim for negligence. <span data-fixed={fixed || undefined}>{fixed ? <Typed key="new" text={NEW} /> : OLD}</span> The motion should be denied.</p>
          </div>
        )}
      </div>
    </div>
  );
}
