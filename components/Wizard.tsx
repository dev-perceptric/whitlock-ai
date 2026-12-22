"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, X } from "lucide-react";
import type { FigureName } from "@/lib/hairline/figures";
import { confirmBox } from "./Confirm";
import { Drawing } from "./Drawing";

/** A second click this soon after a step changes is the end of a double click. */
const SETTLE_MS = 350;
const FIELDS = "input:not([type=hidden]):not(:disabled), textarea:not(:disabled), [role=combobox]:not(:disabled), [role=radio][tabindex='0']";

/** A page laid over the work area, with the sidebar still in reach. Forms and results open here, never in a pop-up. */
export function Takeover({ title, onClose, wide = false, children }: { title: string; onClose: () => void; wide?: boolean; children: React.ReactNode }) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const back = document.activeElement;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && close.current();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (back instanceof HTMLElement) back.focus();
    };
  }, []);
  return (
    <section className="takeover" aria-label={title}>
      <header className="takeover-bar">
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
          <X size={18} />
        </button>
        <span>{title}</span>
      </header>
      <div className={`takeover-body ${wide ? "wide" : ""}`}>{children}</div>
    </section>
  );
}

/** One full page with a large heading, for a panel that is not a set of steps. */
export function Panel({ title, hint, onClose, wide, children }: { title: string; hint?: React.ReactNode; onClose: () => void; wide?: boolean; children: React.ReactNode }) {
  return (
    <Takeover title={title} onClose={onClose} wide={wide}>
      <h1 className="wizard-title">{title}</h1>
      {hint && <p className="wizard-hint">{hint}</p>}
      {children}
    </Takeover>
  );
}

export type WizardStep = {
  /** A short name for the list of steps. */
  name: string;
  /** The question at the top of the step. */
  title: string;
  hint?: React.ReactNode;
  /** What to fill in. A check step gets go(), which jumps back to a step by its name. */
  body: React.ReactNode | ((go: (name: string) => void) => React.ReactNode);
  /** What still needs fixing before moving on, or "". */
  check?: () => string;
};

type Props = {
  title: string;
  steps: WizardStep[];
  /** The last button, such as "Open matter", and its text while saving. */
  finish: string;
  finishing: string;
  busy: boolean;
  /** A problem from the save. */
  error: string;
  onFinish: () => void;
  onClose: () => void;
  /** Editing something that exists: every step is open, and any step can save. */
  editing?: boolean;
  figure?: FigureName;
  "data-testid"?: string;
};

/** A setup wizard: one question at a time, with Back and Next. A single step has no list beside it. */
export function Wizard({ title, steps, finish, finishing, busy, error, onFinish, onClose, editing = false, figure, "data-testid": testId }: Props) {
  const [at, setAt] = useState(0);
  const [reached, setReached] = useState(0);
  const [problem, setProblem] = useState("");
  const body = useRef<HTMLDivElement>(null);
  const touched = useRef(false);
  const moved = useRef(0);
  const index = Math.min(at, steps.length - 1);
  const step = steps[index];
  const last = index === steps.length - 1;

  // Each step starts in its first field, or at its heading when it has none.
  useEffect(() => {
    moved.current = Date.now();
    const el = body.current;
    (el?.querySelector<HTMLElement>(FIELDS) ?? el?.querySelector<HTMLElement>("h1"))?.focus();
  }, [index]);

  const go = (to: number) => {
    touched.current = true;
    setProblem("");
    setAt(to);
    setReached((r) => Math.max(r, to));
  };
  /** The first step up to this one that needs fixing. True when there is none. */
  const ready = (upTo: number) => {
    const bad = steps.slice(0, upTo + 1).findIndex((s) => s.check?.());
    if (bad < 0) return true;
    setAt(bad);
    setProblem(steps[bad].check?.() ?? "");
    return false;
  };
  const save = () => ready(steps.length - 1) && onFinish();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    // A form inside a panel on this page must not send this one too.
    e.stopPropagation();
    if (busy || Date.now() - moved.current < SETTLE_MS) return;
    setProblem("");
    if (last || editing) save();
    else if (ready(index)) go(index + 1);
  };
  const close = async () => {
    if (touched.current && !busy && !(await confirmBox("Leave without saving? What you filled in here will be lost.", "Leave"))) return;
    onClose();
  };

  return (
    <Takeover title={title} onClose={() => void close()} wide={steps.length > 1}>
      <form className={`wizard ${steps.length > 1 ? "" : "single"}`} noValidate onSubmit={submit} onChange={() => (touched.current = true)} data-testid={testId}>
        {steps.length > 1 && (
          <nav className="wizard-rail" aria-label="Steps">
            <p className="wizard-count small muted">
              Step {index + 1} of {steps.length}
            </p>
            <ol>
              {steps.map((s, i) => (
                <li key={s.name}>
                  <button type="button" className={`wizard-step ${i === index ? "on" : ""} ${i < index || (i <= reached && i !== index) ? "done" : ""}`} aria-current={i === index ? "step" : undefined} disabled={!editing && i > reached} onClick={() => (i <= index || ready(i - 1)) && go(i)}>
                    <span className="wizard-dot" aria-hidden="true">
                      {!editing && i < index ? <Check size={12} /> : i + 1}
                    </span>
                    <span className="wizard-name">{s.name}</span>
                  </button>
                </li>
              ))}
            </ol>
            {figure && <Drawing figure={figure} />}
          </nav>
        )}
        <div className="wizard-main">
          <div className="wizard-body" ref={body} key={step.name}>
            <h1 className="wizard-title" tabIndex={-1}>
              {step.title}
            </h1>
            {step.hint && <p className="wizard-hint">{step.hint}</p>}
            {(problem || error) && (
              <div className="alert error" role="alert">
                {problem || error}
              </div>
            )}
            {typeof step.body === "function" ? step.body((name) => go(steps.findIndex((s) => s.name === name))) : step.body}
          </div>
          <div className="wizard-foot">
            {index > 0 && (
              <button type="button" className="btn secondary" onClick={() => go(index - 1)}>
                <ArrowLeft size={15} /> Back
              </button>
            )}
            <span className="spacer" />
            {editing && !last && (
              <button type="button" className="btn secondary" onClick={() => ready(index) && go(index + 1)}>
                Next <ArrowRight size={15} />
              </button>
            )}
            <button type="submit" className="btn" disabled={busy} data-testid={last || editing ? "wizard-finish" : "wizard-next"}>
              {last || editing ? (
                busy ? finishing : finish
              ) : (
                <>
                  Next <ArrowRight size={15} />
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </Takeover>
  );
}

/** The last look before saving. Each line goes back to the step it came from. */
export function CheckList({ rows, go }: { rows: { step: string; label: string; value: React.ReactNode }[]; go: (step: string) => void }) {
  return (
    <dl className="wizard-check">
      {rows.map((r) => (
        <div key={r.label}>
          <dt>{r.label}</dt>
          <dd>{r.value || <span className="muted">Left blank</span>}</dd>
          <button type="button" className="btn ghost sm" onClick={() => go(r.step)} aria-label={`Change ${r.label.toLowerCase()}`}>
            Change
          </button>
        </div>
      ))}
    </dl>
  );
}
