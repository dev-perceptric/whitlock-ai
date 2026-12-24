"use client";

import { Check, Paperclip } from "lucide-react";
import { useState } from "react";

/** The Outlook add-in: file the email, or start a reply. */
export function OutlookDemo() {
  const [saved, setSaved] = useState(false);
  const [reply, setReply] = useState(false);
  return (
    <div className="w-win o-demo" role="group" aria-label="Example email in Outlook">
      <div className="o-mail">
        <b>Signed lease attached</b>
        <span>Dana Whitfield, Granite Tower</span>
        <p>Hi, here’s the signed copy for Suite 1400. Can you confirm the start date?</p>
        <i><Paperclip size={13} aria-hidden /> Lease - signed.pdf</i>
      </div>
      <div className="o-do">
        <button type="button" onClick={() => setSaved(true)} disabled={saved}>{saved ? <><Check size={15} aria-hidden /> Saved to Granite Tower lease</> : "Save to matter"}</button>
        <button type="button" onClick={() => setReply(!reply)} aria-expanded={reply}>{reply ? "Hide the reply" : "Draft a reply"}</button>
      </div>
      <p className="o-reply" data-on={reply || undefined} aria-hidden={!reply}>Hi Dana, thank you for the signed lease. Section 1 says the term starts on the Commencement Date, which is March 1. Please let me know if that’s not what you expected.</p>
    </div>
  );
}
