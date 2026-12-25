"use client";

import { ArrowUp, FileText } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Source } from "./Source";
import { Typed } from "./Typed";
import { useSteps } from "./useSteps";

type Cell = { answer: string; page: number; quote: string };
type Lease = { file: string; ends: string; leave: Cell; heat: Cell };

const LEASES: Lease[] = [
  {
    file: "12 Harbor St", ends: "2029",
    leave: { answer: "Yes", page: 14, quote: "Landlord may end this Lease on 180 days’ notice if it plans to rebuild." },
    heat: { answer: "Tenant", page: 6, quote: "Tenant shall pay for all repairs to the heating and cooling system." },
  },
  {
    file: "88 Mill Rd", ends: "2027",
    leave: { answer: "No", page: 9, quote: "Landlord has no right to end this Lease before the Expiration Date." },
    heat: { answer: "Landlord", page: 11, quote: "Landlord shall maintain the building systems at its own cost." },
  },
  {
    file: "Unit 4, Dock Ln", ends: "2031",
    leave: { answer: "After year five", page: 9, quote: "Landlord may end this Lease after the fifth year on 12 months’ notice." },
    heat: { answer: "Shared", page: 13, quote: "The parties shall split the cost of replacing any building system." },
  },
  {
    file: "7 Station Sq", ends: "2028",
    leave: { answer: "If sold", page: 22, quote: "Landlord may end this Lease if the building is sold." },
    heat: { answer: "Landlord", page: 17, quote: "Landlord is responsible for heating, cooling and plumbing." },
  },
];
type Ask = { key: "leave" | "heat"; ask: string; column: string; reply: string };
const ASKS: Ask[] = [
  { key: "leave", ask: "Compare these leases in a table. Can the landlord end each one early?", column: "Early exit", reply: "Yes, in three of the four leases." },
  { key: "heat", ask: "Who is responsible for heating repairs?", column: "Heating repairs", reply: "The tenant is responsible at Harbor St and shares the cost at Dock Ln." },
];

type Pick = { turn: number; row: number };
type TurnProps = { turn: number; picked: Pick; onPick: (p: Pick) => void; onDone: () => void };

/** One question and its answer: the question types itself, then the table fills in a lease at a time. */
function Turn({ turn, picked, onPick, onDone }: TurnProps) {
  const { key, ask, column, reply } = ASKS[turn];
  const { box, step, going, done, restart } = useSteps(LEASES.length + 1, false);
  const start = useCallback(restart, []); // eslint-disable-line react-hooks/exhaustive-deps -- restart only sets state
  useEffect(() => {
    if (going && done) onDone();
  }, [going, done, onDone]);
  return (
    <div className="t-turn" ref={box} data-done={(going && done) || undefined}>
      <p className="a-ask"><Typed text={ask} onDone={start} /></p>
      {going && step === 0 && <p className="r-wait">Reading 4 leases...</p>}
      {going && step > 0 && (
        <div className="t-reply">
          <p>{reply}</p>
          <table>
            <thead><tr><th>Lease</th><th>Ends</th><th>{column}</th></tr></thead>
            <tbody>
              {LEASES.slice(0, step).map((l, i) => {
                const on = picked.turn === turn && picked.row === i;
                return (
                  <tr key={l.file} data-on={on || undefined}>
                    <td>{l.file}</td>
                    <td>{l.ends}</td>
                    <td><button type="button" aria-pressed={on} onClick={() => onPick({ turn, row: i })}>{l[key].answer} <i aria-label={`Source ${i + 1}`}>{i + 1}</i></button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** Four leases compared in a chat. Each answer has a source to open, and a follow-up works the same way. */
export function TableDemo() {
  const [turns, setTurns] = useState(0);
  const [answered, setAnswered] = useState(0);
  const [picked, setPicked] = useState<Pick | null>(null);
  const talk = useRef<HTMLDivElement>(null);
  const finish = useCallback(() => setAnswered(turns), [turns]);
  const next = ASKS[turns];
  const cell = picked && LEASES[picked.row][ASKS[picked.turn].key];

  // A follow-up goes to the top of the chat, with its answer under it, the way it does in the app.
  useEffect(() => {
    const last = talk.current?.lastElementChild as HTMLElement | null;
    if (turns > 1 && last) talk.current?.scrollTo({ top: last.offsetTop - 24, behavior: "smooth" });
  }, [turns]);

  return (
    <div className="w-win t-demo" role="group" aria-label="Example comparison of four leases">
      <div className="r-chat">
        <div className="a-bar"><FileText size={16} aria-hidden /><b>Harbor leases</b><span>4 files</span></div>
        <div className="r-talk" ref={talk}>
          {!turns && <p className="r-hello">Ask a question about all four leases.</p>}
          {ASKS.slice(0, turns).map((a, i) => <Turn key={a.key} turn={i} picked={picked ?? { turn: -1, row: -1 }} onPick={setPicked} onDone={finish} />)}
        </div>
        <div className="r-send">
          <p data-empty={!next || answered < turns || undefined}>{next && answered === turns ? next.ask : "Ask a follow-up..."}</p>
          <button type="button" className="r-up" aria-label="Send" disabled={!next || answered < turns} onClick={() => setTurns(turns + 1)}><ArrowUp size={18} aria-hidden /></button>
        </div>
      </div>
      <div className="t-open" aria-live="polite">
        {cell && picked ? <Source file={LEASES[picked.row].file} page={cell.page} quote={cell.quote} /> : <p className="r-hello">Select a source to view the lease wording.</p>}
      </div>
    </div>
  );
}
