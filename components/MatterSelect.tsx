"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/client";

export type MatterOption = { id: string; number: string; name: string; client: string };

/** Open matters the user can file work under. Loaded once per page. */
export function useOpenMatters(): MatterOption[] {
  const [matters, setMatters] = useState<MatterOption[]>([]);
  useEffect(() => {
    let live = true;
    const load = async () => {
      try {
        const r = await api<{ matters: MatterOption[] }>("/api/matters?open=1");
        if (live) setMatters(r.matters);
      } catch {
        // No matters to pick from; the picker stays on "No matter".
      }
    };
    load();
    return () => {
      live = false;
    };
  }, []);
  return matters;
}

export function matterLabel(m: MatterOption): string {
  return [m.number, m.name].filter(Boolean).join(" · ") + (m.client ? ` (${m.client})` : "");
}

/** A select of open matters, with "No matter" first. */
export function MatterSelect({
  id,
  name,
  value,
  onChange,
  label = "Matter",
}: {
  id: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  label?: string;
}) {
  const matters = useOpenMatters();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} name={name} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">No matter</option>
        {matters.map((m) => (
          <option key={m.id} value={m.id}>
            {matterLabel(m)}
          </option>
        ))}
      </select>
    </div>
  );
}
