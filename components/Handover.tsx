"use client";

import { useState } from "react";
import { UserMinus } from "lucide-react";
import { api } from "@/lib/client";
import type { Handed, Left, Work } from "@/lib/handover";
import { useAction } from "./Matters";
import type { Person } from "./PeoplePicker";
import { Select } from "./Select";
import { CheckList, Wizard } from "./Wizard";

const LATER = "later";
const WORDS: Record<keyof Work, [string, string]> = {
  matters: ["matter", "matters"],
  vaults: ["Vault", "Vaults"],
  threads: ["thread", "threads"],
  rows: ["review row", "review rows"],
  watches: ["watched topic", "watched topics"],
  workflows: ["workflow", "workflows"],
};

/** "2 matters, 1 Vault and 4 threads", or "" when there is nothing. */
function inWords(w: Work): string {
  const parts = (Object.keys(WORDS) as (keyof Work)[]).filter((k) => w[k] > 0).map((k) => `${w[k]} ${WORDS[k][w[k] === 1 ? 0 : 1]}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : (parts[0] ?? "");
}

const outcome = (m: Handed, to: string) =>
  `${inWords(m) || "Nothing"} moved to ${to}.${m.keptBack ? ` ${m.keptBack} ${m.keptBack === 1 ? "matter stays" : "matters stay"} behind, because ${to} is walled off from ${m.keptBack === 1 ? "it" : "them"}.` : ""}`;

type Who = { id: string; name: string };

function PickHeir({ people, value, onChange, later }: { people: Person[]; value: string; onChange: (id: string) => void; later: boolean }) {
  const list = people.map((p) => ({ value: p.id, label: p.name, hint: p.email }));
  return (
    <>
      <div className="field">
        <label htmlFor="heir">Who takes over</label>
        <Select id="heir" data-testid="heir" value={value || null} placeholder="Pick a colleague" onChange={onChange} options={later ? [{ value: LATER, label: "Nobody yet", hint: "You can hand it over later from this page." }, ...list] : list} />
      </div>
      <p className="muted small">Threads they kept outside any matter or Vault aren&apos;t moved, because those are their own notes. Matters a colleague is walled off from stay where they are.</p>
    </>
  );
}

/** Remove someone from the firm, with a chance to hand their work to a colleague first. */
export function RemoveMember({ who, firm, work, people }: { who: Who; firm: string; work: Work; people: Person[] }) {
  const { busy, error, run, router } = useAction();
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState("");
  const holds = inWords(work);
  const heir = people.find((p) => p.id === to);
  const remove = () =>
    void run(async () => {
      await api(`/api/org/members/${who.id}`, { method: "DELETE" });
      if (heir) await api("/api/org/handover", { body: { from: who.id, to: heir.id } });
      setOpen(false);
      router.refresh();
    });
  const check = {
    name: "Check",
    title: `Remove ${who.name}?`,
    hint: `They'll be signed out everywhere and can't open anything at ${firm} any more.`,
    body: (go: (name: string) => void) => <CheckList go={go} rows={holds ? [{ step: "Work", label: "Their work", value: heir ? `${holds}, to ${heir.name}` : `${holds}, kept in their name for now` }] : []} />,
  };
  const steps = holds
    ? [
        {
          name: "Work",
          title: `Who takes over from ${who.name}?`,
          hint: `They have ${holds}. Handing it over keeps the work moving.`,
          check: () => (to ? "" : "Please pick a colleague, or choose Nobody yet."),
          body: <PickHeir people={people} value={to} onChange={setTo} later />,
        },
        check,
      ]
    : [check];
  return (
    <>
      <button className="icon-btn" onClick={() => setOpen(true)} aria-label={`Remove ${who.name} from the firm`} title="Remove from the firm" data-testid={`remove-${who.id}`}>
        <UserMinus size={16} />
      </button>
      {open && <Wizard title={`Remove ${who.name}`} steps={steps} finish="Remove" finishing="Removing..." busy={busy} error={error} onFinish={remove} onClose={() => setOpen(false)} data-testid="remove-member" />}
    </>
  );
}

/** People who left with work still in their name. */
export function LeftBehind({ left, people }: { left: Left[]; people: Person[] }) {
  const { busy, error, run, router } = useAction();
  const [who, setWho] = useState<Left | null>(null);
  const [to, setTo] = useState("");
  const [done, setDone] = useState("");
  const heir = people.find((p) => p.id === to);
  if (!left.length && !done) return null;
  const move = () =>
    void run(async () => {
      if (!who || !heir) return;
      const r = await api<{ moved: Handed }>("/api/org/handover", { body: { from: who.id, to: heir.id } });
      setDone(outcome(r.moved, heir.name));
      setWho(null);
      setTo("");
      router.refresh();
    });
  return (
    <div data-testid="left-behind">
      <h3 className="sub-head">Work left behind</h3>
      {done && <div className="alert success">{done}</div>}
      {left.length > 0 && (
        <table className="dtable space-bottom">
          <tbody>
            {left.map((p) => (
              <tr key={p.id}>
                <td>
                  {p.name}
                  <div className="muted small">{p.email}</div>
                </td>
                <td className="dim">{inWords(p.work)}</td>
                <td className="num">
                  <button className="btn secondary sm" onClick={() => setWho(p)}>
                    Hand over
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {who && (
        <Wizard
          title={`Hand over ${who.name}'s work`}
          finish="Hand over"
          finishing="Moving..."
          busy={busy}
          error={error}
          onFinish={move}
          onClose={() => setWho(null)}
          data-testid="handover"
          steps={[
            {
              name: "Who",
              title: "Who takes over?",
              hint: `${who.name} left ${inWords(who.work)} behind.`,
              check: () => (heir ? "" : "Please pick a colleague."),
              body: <PickHeir people={people} value={to} onChange={setTo} later={false} />,
            },
          ]}
        />
      )}
    </div>
  );
}
