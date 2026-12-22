"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Trash2, X } from "lucide-react";
import { api } from "@/lib/client";
import { confirmBox, noticeBox } from "./Confirm";

/** Small form that POSTs JSON fields, then goes to a page or refreshes. */
export function QuickForm({
  action,
  fields,
  submitLabel,
  redirectTo,
  inline = false,
}: {
  action: string;
  fields: {
    name: string;
    label: string;
    placeholder?: string;
    type?: "text" | "textarea" | "email" | "password";
    required?: boolean;
    hint?: string;
    autoComplete?: string;
  }[];
  submitLabel: string;
  /** Use {id} to insert the id the API returns. */
  redirectTo?: string;
  inline?: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const el = e.currentTarget;
    setBusy(true);
    setError("");
    try {
      const res = await api<{ id?: string }>(action, { body: Object.fromEntries(new FormData(el).entries()) });
      el.reset();
      if (redirectTo) router.push(redirectTo.replace("{id}", res.id ?? ""));
      else router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      {error && <div className="alert error">{error}</div>}
      <div className={inline ? "row" : undefined} style={inline ? { alignItems: "flex-end" } : undefined}>
        {fields.map((f) => (
          <div className="field" key={f.name} style={inline ? { flex: 1, minWidth: 180, marginBottom: 0 } : undefined}>
            <label htmlFor={`${action}-${f.name}`}>{f.label}</label>
            {f.type === "textarea" ? (
              <textarea id={`${action}-${f.name}`} name={f.name} placeholder={f.placeholder} required={f.required} />
            ) : (
              <input
                id={`${action}-${f.name}`}
                name={f.name}
                type={f.type ?? "text"}
                placeholder={f.placeholder}
                required={f.required}
                autoComplete={f.autoComplete ?? "off"}
              />
            )}
            {f.hint && <div className="hint">{f.hint}</div>}
          </div>
        ))}
        <button className="btn" type="submit" disabled={busy}>
          {busy ? "Saving..." : submitLabel}
        </button>
      </div>
    </form>
  );
}

/** A button that sends DELETE (after confirming), then goes somewhere or refreshes. */
export function DeleteButton({ url, confirmText, redirectTo, label = "Delete" }: { url: string; confirmText: string; redirectTo?: string; label?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function onClick() {
    if (!(await confirmBox(confirmText, label))) return;
    setBusy(true);
    try {
      await api(url, { method: "DELETE" });
      if (redirectTo) router.push(redirectTo);
      else router.refresh();
    } catch (err) {
      await noticeBox((err as Error).message);
      setBusy(false);
    }
  }
  return (
    <button className="btn danger" onClick={onClick} disabled={busy}>
      {label === "Delete" ? <Trash2 size={14} /> : <X size={14} />} {busy ? "Working..." : label}
    </button>
  );
}
