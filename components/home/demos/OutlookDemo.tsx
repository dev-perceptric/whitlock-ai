"use client";

import { Check, Paperclip } from "lucide-react";
import { useState } from "react";

const TABS = ["Save", "Ask", "Reply"];

/** The Outlook add-in under an open email: save it, ask about it, or start a reply. */
export function OutlookDemo() {
  const [tab, setTab] = useState(0);
  const [saved, setSaved] = useState(false);
  const views = [
    <button key="save" type="button" className="o-go" onClick={() => setSaved(true)} disabled={saved}>{saved ? <><Check size={17} aria-hidden /> Saved to Granite Tower lease</> : "Save to Granite Tower lease"}</button>,
    <div key="ask"><b>Did the rent change?</b><p>No. The rent remains $48,000 a month.</p></div>,
    <p key="reply">Hi Dana, thank you for the signed lease. We will confirm the start date by Friday.</p>,
  ];
  return (
    <div className="w-win o-demo" role="group" aria-label="Example email in Outlook">
      <div className="o-mail">
        <b>Signed lease attached</b>
        <p>Here’s the signed copy. Can you confirm the start date?</p>
        <i><Paperclip size={15} aria-hidden /> Signed lease.pdf</i>
      </div>
      <div className="o-tabs">{TABS.map((t, i) => <button key={t} type="button" aria-pressed={i === tab} onClick={() => setTab(i)}>{t}</button>)}</div>
      <div className="o-view" key={tab}>{views[tab]}</div>
    </div>
  );
}
