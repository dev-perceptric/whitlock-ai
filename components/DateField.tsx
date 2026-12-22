"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { monthGrid, moveDay, readDay, showDay, today } from "@/lib/typed-day";
import { Floating } from "./Floating";

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const WEEK = 7;
const YEAR = 12;

type Props = { id?: string; name?: string; value?: string; defaultValue?: string; onChange?: (value: string) => void; /** Send the form as soon as a date is picked or typed, so a filter needs no button. */ submits?: boolean; disabled?: boolean; placeholder?: string; "aria-label"?: string };

/**
 * Whitlock's date field: type a date in the usual ways, or pick it from the calendar. It gives
 * back YYYY-MM-DD. Text that is not a date is passed on as typed, so the save can refuse it.
 */
export function DateField({ id, name, value, defaultValue = "", onChange, submits = false, disabled, placeholder = "e.g. 3/14/2026", "aria-label": label }: Props) {
  const [text, setText] = useState(showDay(readDay(value ?? defaultValue) ?? "") || (value ?? defaultValue));
  const [open, setOpen] = useState(false);
  const [left, setLeft] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const hidden = useRef<HTMLInputElement>(null);
  const day = readDay(text);
  const sent = useRef(day ?? "");
  const [send, setSend] = useState(0);
  // Waits for the new date to be in the form before sending it.
  useEffect(() => {
    if (!submits || !send || !hidden.current || hidden.current.value === sent.current) return;
    sent.current = hidden.current.value;
    hidden.current.form?.requestSubmit();
  }, [send, submits]);
  const wrong = left && text.trim() !== "" && !day;
  const change = (next: string) => {
    setText(next);
    onChange?.(readDay(next) ?? next.trim());
  };
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  return (
    <span className="date-field">
      <span className="date-box" ref={wrap}>
        <input
          type="text"
          id={id}
          value={text}
          disabled={disabled}
          aria-label={label}
          aria-invalid={wrong}
          placeholder={placeholder}
          autoComplete="off"
          onChange={(e) => {
            setLeft(false);
            change(e.target.value);
          }}
          onBlur={() => {
            setLeft(true);
            if (day) setText(showDay(day));
            if (day || !text.trim()) setSend((n) => n + 1);
          }}
        />
        <button ref={button} type="button" className="icon-btn" disabled={disabled} aria-label={label ? `Calendar for ${label}` : "Open the calendar"} aria-expanded={open} onClick={() => setOpen(!open)}>
          <CalendarDays size={16} />
        </button>
      </span>
      {name && <input ref={hidden} type="hidden" name={name} value={day ?? text.trim()} />}
      {wrong && <span className="hint error-text">Try a date like 3/14/2026.</span>}
      {open && (
        <Floating anchor={wrap} onClose={() => setOpen(false)} className="calendar">
          <Calendar
            day={day}
            onClose={close}
            onPick={(d) => {
              change(d);
              setText(showDay(d));
              setSend((n) => n + 1);
              close();
            }}
          />
        </Floating>
      )}
    </span>
  );
}

function Calendar({ day, onPick, onClose }: { day: string | null; onPick: (day: string) => void; onClose: () => void }) {
  const [now] = useState(() => today());
  const [at, setAt] = useState(day ?? now);
  const grid = useRef<HTMLDivElement>(null);
  const [year, month] = at.split("-").map(Number);
  const move = (by: { days?: number; months?: number }) => setAt((d) => moveDay(d, by));

  // Focus follows the marked day when it moves by keyboard, and starts there when the calendar opens.
  const follow = useRef(true);
  useEffect(() => {
    if (follow.current) grid.current?.querySelector<HTMLElement>("[tabindex='0']")?.focus();
    follow.current = false;
  }, [at]);

  const keys = (e: React.KeyboardEvent) => {
    const steps: Record<string, { days?: number; months?: number }> = {
      ArrowLeft: { days: -1 },
      ArrowRight: { days: 1 },
      ArrowUp: { days: -WEEK },
      ArrowDown: { days: WEEK },
      PageUp: { months: -1 },
      PageDown: { months: 1 },
    };
    if (!steps[e.key]) return;
    e.preventDefault();
    follow.current = true;
    move(steps[e.key]);
  };
  const arrow = (label: string, months: number, icon: React.ReactNode) => (
    <button type="button" className="icon-btn" aria-label={label} onClick={() => move({ months })}>
      {icon}
    </button>
  );
  return (
    <div
      role="dialog"
      aria-label="Pick a date"
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        onClose();
      }}
    >
      <div className="cal-head">
        {arrow("Year before", -YEAR, <ChevronsLeft size={15} />)}
        {arrow("Month before", -1, <ChevronLeft size={15} />)}
        <span aria-live="polite">{new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}</span>
        {arrow("Next month", 1, <ChevronRight size={15} />)}
        {arrow("Next year", YEAR, <ChevronsRight size={15} />)}
      </div>
      <div className="cal-grid" ref={grid} onKeyDown={keys}>
        {WEEKDAYS.map((d) => (
          <span key={d} className="cal-weekday" aria-hidden="true">
            {d}
          </span>
        ))}
        {monthGrid(year, month).map((d) => (
          <button key={d.day} type="button" tabIndex={d.day === at ? 0 : -1} className={`cal-day ${d.inMonth ? "" : "out"} ${d.day === day ? "on" : ""} ${d.day === now ? "now" : ""}`} aria-label={showDay(d.day)} aria-pressed={d.day === day} onClick={() => onPick(d.day)}>
            {Number(d.day.split("-").at(-1))}
          </button>
        ))}
      </div>
      <div className="cal-foot">
        <button type="button" className="btn ghost sm" onClick={() => onPick("")}>
          Clear
        </button>
        <button type="button" className="btn ghost sm" onClick={() => onPick(now)}>
          Today
        </button>
      </div>
    </div>
  );
}
