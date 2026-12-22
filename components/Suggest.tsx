"use client";

import { useId, useRef, useState } from "react";
import { matching, nextChoice } from "@/lib/choices";
import { Floating } from "./Floating";

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value" | "list"> & { value: string; onChange: (value: string) => void; suggestions: string[] };

/** A text box that suggests as you type. Any text is allowed, so the list is only a help. */
export function Suggest({ value, onChange, suggestions, ...rest }: Props) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const box = useRef<HTMLInputElement>(null);
  const listId = useId();
  const all = suggestions.map((s) => ({ value: s, label: s }));
  // Once a suggestion is filled in, the whole list is more use than that one line.
  const shown = suggestions.includes(value) ? all : matching(all, value);
  const showing = open && shown.length > 0;
  const pick = (text: string) => {
    onChange(text);
    setOpen(false);
    setActive(-1);
  };
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      setActive(nextChoice(shown, active, e.key === "ArrowDown" ? 1 : -1));
    } else if (showing && e.key === "Enter" && shown[active]) {
      e.preventDefault();
      pick(shown[active].value);
    } else if (showing && e.key === "Escape") {
      e.stopPropagation();
      setOpen(false);
    } else if (e.key === "Tab") setOpen(false);
  };
  return (
    <>
      <input
        {...rest}
        ref={box}
        type="text"
        role="combobox"
        aria-expanded={showing}
        aria-autocomplete="list"
        aria-controls={showing ? listId : undefined}
        aria-activedescendant={showing && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        value={value}
        onClick={() => setOpen(true)}
        onKeyDown={keys}
        onChange={(e) => {
          onChange(e.target.value);
          setActive(-1);
          setOpen(true);
        }}
      />
      {showing && (
        <Floating anchor={box} onClose={() => setOpen(false)} className="select-panel" matchWidth>
          <ul id={listId} role="listbox" className="select-list" aria-label="Suggestions">
            {shown.map((s, i) => (
              <li key={s.value} id={`${listId}-${i}`} role="option" aria-selected={i === active} className={`select-option ${i === active ? "active" : ""}`} onMouseMove={() => setActive(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(s.value)}>
                {s.label}
              </li>
            ))}
          </ul>
        </Floating>
      )}
    </>
  );
}
