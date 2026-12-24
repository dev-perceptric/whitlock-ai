"use client";

import { Check, Paperclip } from "lucide-react";
import { useState } from "react";

const TABS = ["Save", "Ask", "Reply", "Review"];
const ATTACHED = ["Lease - signed.pdf", "Floor plan.pdf"];

/** The Outlook add-in beside an open email: save it, ask about it, reply to it or review what's attached. */
export function OutlookDemo() {
  const [tab, setTab] = useState(0);
  const [saved, setSaved] = useState(false);
  const views = [
    <div key="save">
      <p>Save the email and {ATTACHED.length} attachments to:</p>
      <p className="o-pick">Granite Tower lease</p>
      <button type="button" className="o-go" onClick={() => setSaved(true)} disabled={saved}>{saved ? <><Check size={15} aria-hidden /> Saved to the matter</> : "Save to matter"}</button>
    </div>,
    <div key="ask">
      <p className="o-pick">Did they change the rent we agreed on?</p>
      <p>No. The signed lease keeps base rent at $48,000 per month, rising 3% each year <i>1</i>.</p>
      <small>1. Lease - signed.pdf, section 2</small>
    </div>,
    <div key="reply">
      <p className="o-pick">Hi Dana, thank you for the signed lease. The term is ten years from the Commencement Date, so please confirm the date you have in mind. We’ll add it to our records.</p>
      <small>A draft for you to edit. You press send.</small>
    </div>,
    <div key="review">
      <p>2 issues in Lease - signed.pdf</p>
      <ul>
        <li><i data-level="high">high</i> No right to end early</li>
        <li><i data-level="medium">medium</i> Commencement Date is blank</li>
      </ul>
      <small>You can reply with the issues list attached.</small>
    </div>,
  ];
  return (
    <div className="w-win o-demo" role="group" aria-label="Example email in Outlook">
      <div className="o-mail">
        <b>Signed lease attached</b>
        <span>Dana Whitfield, Granite Tower Owner LP</span>
        <p>Hi Maya,</p>
        <p>Here’s the signed copy for Suite 1400, with the floor plan. Can you confirm the start date on your side?</p>
        <p>Thanks, Dana</p>
        {ATTACHED.map((a) => <i key={a}><Paperclip size={13} aria-hidden /> {a}</i>)}
      </div>
      <div className="o-pane">
        <b>Whitlock</b>
        <div className="o-tabs">{TABS.map((t, i) => <button key={t} type="button" aria-pressed={i === tab} onClick={() => setTab(i)}>{t}</button>)}</div>
        <div className="o-view">{views[tab]}</div>
      </div>
    </div>
  );
}
