"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";

export function RenameFirm({ current }: { current: string }) {
  const router = useRouter();
  const [name, setName] = useState(current);
  const [msg, setMsg] = useState<{ kind: "error" | "info"; text: string } | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    try {
      await api("/api/org", { method: "PATCH", body: { name } });
      setMsg({ kind: "info", text: "Saved." });
      router.refresh();
    } catch (err) {
      setMsg({ kind: "error", text: (err as Error).message });
    }
  }

  return (
    <form onSubmit={save}>
      {msg && <div className={`alert ${msg.kind}`}>{msg.text}</div>}
      <div className="row" style={{ alignItems: "flex-end" }}>
        <div style={{ flex: 1 }}>
          <label htmlFor="firm-name">Firm name</label>
          <input id="firm-name" type="text" value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} />
        </div>
        <button className="btn secondary" type="submit" disabled={!name.trim() || name === current}>
          Save
        </button>
      </div>
    </form>
  );
}
