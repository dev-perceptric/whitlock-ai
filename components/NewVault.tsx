"use client";

import Link from "next/link";
import { useState } from "react";
import { Briefcase, Building2, Lock, Plus } from "lucide-react";
import { api } from "@/lib/client";
import { Choices } from "./Choices";
import { useAction } from "./Matters";
import { matterLabel, MatterSelect, useOpenMatters } from "./MatterSelect";
import { Wizard } from "./Wizard";

type Visibility = "private" | "matter" | "firm";

/** Opens the new Vault wizard. From a matter's page, the Vault starts filed under that matter. */
export function NewVault({ matterId = "" }: { matterId?: string }) {
  return (
    <Link className="btn" href={matterId ? `/vault/new?matter=${matterId}` : "/vault/new"}>
      <Plus size={16} /> New Vault
    </Link>
  );
}

/** Set up a Vault: what it holds, which matter it belongs to, and who can see it. */
export function NewVaultWizard({ matterId }: { matterId: string }) {
  const { busy, error, run, router } = useAction();
  const matters = useOpenMatters();
  const [d, setD] = useState({ name: "", description: "" });
  const [matter, setMatter] = useState(matterId);
  const [visibility, setVisibility] = useState<Visibility>(matterId ? "matter" : "private");
  const filed = matters.find((m) => m.id === matter);

  const create = () =>
    void run(async () => {
      const r = await api<{ id: string }>("/api/vaults", { body: { ...d, matterId: matter, visibility } });
      router.push(`/vault/${r.id}`);
      router.refresh();
    }, false);

  return (
    <Wizard
      title="New Vault"
      finish="Create Vault"
      finishing="Creating..."
      busy={busy}
      error={error}
      onFinish={create}
      onClose={() => router.push(matterId ? `/matters/${matterId}` : "/vault")}
      figure="vaults"
      data-testid="new-vault"
      steps={[
        {
          name: "Basics",
          title: "What goes in this Vault?",
          hint: "A Vault keeps one project's files together, so you can ask questions across all of them.",
          check: () => (d.name.trim() ? "" : "Please give the Vault a name, so you can find it later."),
          body: (
            <>
              <div className="field">
                <label htmlFor="vault-name">Name</label>
                <input id="vault-name" type="text" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} maxLength={120} placeholder="e.g. Project Atlas – Merger Agreements" autoComplete="off" aria-required="true" />
              </div>
              <div className="field">
                <label htmlFor="vault-desc">
                  Description <span className="muted">(optional)</span>
                </label>
                <input id="vault-desc" type="text" value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} maxLength={500} placeholder="What is in this Vault?" autoComplete="off" />
              </div>
            </>
          ),
        },
        {
          name: "Matter",
          title: "Is it for a matter?",
          hint: "Filing it under a matter keeps the work in one place, and the matter's ethical wall covers it too.",
          body: (
            <MatterSelect
              id="vault-matter"
              value={matter}
              onChange={(v) => {
                setMatter(v);
                if (!v && visibility === "matter") setVisibility("private");
              }}
            />
          ),
        },
        {
          name: "Sharing",
          title: "Who can see it?",
          hint: "You can change this and add people any time with Share.",
          body: (
            <Choices
              label="Who can see it"
              value={visibility}
              onChange={setVisibility}
              options={[
                { value: "private", label: "Private", hint: "Only you, people you add, and firm admins.", icon: Lock },
                ...(matter ? [{ value: "matter" as const, label: "The matter team", hint: filed ? `Everyone on the team for ${matterLabel(filed)}.` : "Everyone on the matter's team.", icon: Briefcase }] : []),
                { value: "firm", label: "Everyone in the firm", hint: "Every member can see and edit it.", icon: Building2 },
              ]}
            />
          ),
        },
      ]}
    />
  );
}
