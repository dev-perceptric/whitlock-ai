"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { matching, nextChoice, type Choice } from "@/lib/choices";
import { Floating } from "./Floating";

/** Longer lists get a search box. */
const SEARCH_FROM = 9;

type Props<T extends string> = {
  options: Choice<T>[];
  /** The picked value. null shows the placeholder. Leave it out in a plain form and use defaultValue. */
  value?: T | null;
  defaultValue?: T;
  onChange?: (value: T) => void;
  /** Sends the picked value with the form around it. */
  name?: string;
  /** Send the form as soon as something is picked, so a filter needs no button. */
  submits?: boolean;
  id?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  title?: string;
  onClick?: (e: React.MouseEvent) => void;
  "aria-label"?: string;
  "data-testid"?: string;
};

/** Whitlock's dropdown. Use it in place of a browser select, on every screen. */
export function Select<T extends string = string>({ options, value, defaultValue, onChange, name, submits = false, placeholder = "Pick one", className = "", onClick, ...rest }: Props<T>) {
  const [own, setOwn] = useState<T | null>(defaultValue ?? options[0]?.value ?? null);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [active, setActive] = useState(-1);
  const button = useRef<HTMLButtonElement>(null);
  const hidden = useRef<HTMLInputElement>(null);
  const listId = useId();
  const current = value === undefined ? own : value;
  const picked = options.find((o) => o.value === current);
  const searchable = options.length >= SEARCH_FROM;
  const shown = matching(options, typed);

  // A form's reset puts the first choice back, as it does for a text box.
  const first = defaultValue ?? options[0]?.value ?? null;
  useEffect(() => {
    const form = hidden.current?.form;
    const reset = () => setOwn(first);
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, [first]);

  useEffect(() => {
    if (open) document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [open, active, listId]);

  const show = () => {
    setTyped("");
    setActive(options.findIndex((o) => o.value === current));
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  const pick = (o: Choice<T> | undefined) => {
    if (!o || o.disabled) return;
    setOwn(o.value);
    close();
    if (o.value === current) return;
    onChange?.(o.value);
    if (!submits || !hidden.current) return;
    hidden.current.value = o.value;
    hidden.current.form?.requestSubmit();
  };

  const keys = (e: React.KeyboardEvent) => {
    if (!open) {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      return show();
    }
    const typing = searchable && e.key === " ";
    const act: Record<string, () => void> = {
      ArrowDown: () => setActive(nextChoice(shown, active, 1)),
      ArrowUp: () => setActive(nextChoice(shown, active, -1)),
      Home: () => setActive(nextChoice(shown, -1, 1)),
      End: () => setActive(nextChoice(shown, shown.length, -1)),
      Enter: () => pick(shown[active]),
      " ": () => pick(shown[active]),
      Escape: () => {
        e.stopPropagation();
        close();
      },
    };
    // Tab moves on from the dropdown, like it does from any other field.
    if (e.key === "Tab") return close();
    if (act[e.key] && !typing) {
      e.preventDefault();
      act[e.key]();
    } else if (!searchable && e.key.length === 1) {
      const letter = e.key.toLowerCase();
      const from = shown.findIndex((o, i) => i > active && o.label.toLowerCase().startsWith(letter));
      const at = from >= 0 ? from : shown.findIndex((o) => o.label.toLowerCase().startsWith(letter));
      if (at >= 0) setActive(at);
    }
  };

  const list = {
    "aria-controls": open ? listId : undefined,
    "aria-activedescendant": open && active >= 0 ? `${listId}-${active}` : undefined,
  };
  return (
    <>
      <button
        {...rest}
        {...list}
        ref={button}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`select ${className}`}
        data-value={current ?? ""}
        onKeyDown={keys}
        onClick={(e) => {
          onClick?.(e);
          if (open) close();
          else show();
        }}
      >
        <span className={`select-text ${picked ? "" : "none"}`}>{picked?.label ?? placeholder}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {name && <input ref={hidden} type="hidden" name={name} value={current ?? ""} />}
      {open && (
        <Floating anchor={button} onClose={() => setOpen(false)} className="select-panel" matchWidth>
          {searchable && (
            <div className="select-search">
              <Search size={14} aria-hidden="true" />
              <input
                type="text"
                autoFocus
                autoComplete="off"
                placeholder="Search"
                aria-label="Search the list"
                {...list}
                value={typed}
                onKeyDown={keys}
                onChange={(e) => {
                  setTyped(e.target.value);
                  setActive(nextChoice(matching(options, e.target.value), -1, 1));
                }}
              />
            </div>
          )}
          <ul id={listId} role="listbox" aria-label={rest["aria-label"]} className="select-list">
            {shown.map((o, i) => (
              <li
                key={o.value}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={o.value === current}
                aria-disabled={o.disabled}
                data-value={o.value}
                className={`select-option ${i === active ? "active" : ""}`}
                onMouseMove={() => !o.disabled && i !== active && setActive(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.stopPropagation();
                  pick(o);
                }}
              >
                <span className="select-label">
                  {o.label}
                  {o.hint && <span className="muted small">{o.hint}</span>}
                </span>
                {o.value === current && <Check size={15} aria-hidden="true" />}
              </li>
            ))}
            {!shown.length && <li className="select-empty muted small">{options.length ? "Nothing matches." : "Nothing to pick yet."}</li>}
          </ul>
        </Floating>
      )}
    </>
  );
}
