"use client";

import { useState } from "react";
import { api } from "@/lib/client";
import { STYLE_NOTE_MAX, type AnswerStyle } from "@/lib/answer-style";
import { Choices } from "./Choices";
import { useAction } from "./Matters";

const LENGTHS: { value: AnswerStyle["length"]; label: string; hint: string }[] = [
  { value: "short", label: "Short", hint: "The answer first, then only what you need to act on it." },
  { value: "", label: "Standard", hint: "Whitlock decides from the question." },
  { value: "detailed", label: "Detailed", hint: "The reasoning, with exceptions and open points." },
];
const LAYOUTS: { value: AnswerStyle["layout"]; label: string; hint: string }[] = [
  { value: "bullets", label: "Bullet points", hint: "Easy to scan." },
  { value: "", label: "Either", hint: "Whitlock decides from the question." },
  { value: "prose", label: "Paragraphs", hint: "Easy to paste into an email or a memo." },
];

/** How one person likes chat answers. Each choice saves as soon as it is picked. */
export function AnswerStyleCard({ style }: { style: AnswerStyle }) {
  const [now, setNow] = useState(style);
  const [saved, setSaved] = useState(style);
  const { busy, error, run } = useAction();
  const save = (next: AnswerStyle) => {
    setNow(next);
    run(async () => {
      const r = await api<{ style: AnswerStyle }>("/api/account/style", { method: "PUT", body: next });
      setNow(r.style);
      setSaved(r.style);
    });
  };
  return (
    <div className="answer-style" data-testid="answer-style">
      <p className="small muted">This shapes your own chat answers. Drafted documents keep their usual form, and you can still ask for something different in any message.</p>
      {error && <div className="alert error">{error}</div>}
      <div className="field">
        <span className="label">Length</span>
        <Choices label="Answer length" value={now.length} options={LENGTHS} onChange={(length) => save({ ...now, length })} />
      </div>
      <div className="field">
        <span className="label">Layout</span>
        <Choices label="Answer layout" value={now.layout} options={LAYOUTS} onChange={(layout) => save({ ...now, layout })} />
      </div>
      <form
        className="field"
        onSubmit={(e) => {
          e.preventDefault();
          save(now);
        }}
      >
        <label htmlFor="style-note">Anything else? (optional)</label>
        <div className="row">
          <input id="style-note" type="text" value={now.note} maxLength={STYLE_NOTE_MAX} placeholder="e.g. Use Oxford commas and spell out party names" onChange={(e) => setNow({ ...now, note: e.target.value })} />
          <button className="btn secondary" type="submit" disabled={busy || now.note.trim() === saved.note}>
            Save
          </button>
        </div>
      </form>
    </div>
  );
}
