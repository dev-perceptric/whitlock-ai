"use client";

import { useRef } from "react";
import type { LucideIcon } from "lucide-react";
import { nextChoice, type Choice } from "@/lib/choices";

/** Pick one of a few, shown as cards with a line on what each one means. */
export function Choices<T extends string>({ label, value, options, onChange, disabled = false }: { label: string; value: T; options: (Choice<T> & { icon?: LucideIcon })[]; onChange: (value: T) => void; disabled?: boolean }) {
  const group = useRef<HTMLDivElement>(null);
  const at = options.findIndex((o) => o.value === value);
  const keys = (e: React.KeyboardEvent) => {
    const step = ["ArrowDown", "ArrowRight"].includes(e.key) ? 1 : ["ArrowUp", "ArrowLeft"].includes(e.key) ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = nextChoice(options, at, step);
    if (next === at) return;
    onChange(options[next].value);
    group.current?.querySelectorAll<HTMLElement>("[role=radio]")[next]?.focus();
  };
  return (
    <div className="share-options" role="radiogroup" aria-label={label} ref={group} onKeyDown={keys}>
      {options.map((o, i) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} tabIndex={i === Math.max(at, 0) ? 0 : -1} disabled={disabled || o.disabled} data-value={o.value} className={`share-option ${o.value === value ? "on" : ""}`} onClick={() => onChange(o.value)}>
          {o.icon && <o.icon size={16} />}
          <span>
            <b>{o.label}</b>
            {o.hint && <span className="muted small">{o.hint}</span>}
          </span>
        </button>
      ))}
    </div>
  );
}
