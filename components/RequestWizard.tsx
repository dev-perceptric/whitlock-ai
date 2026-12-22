"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, UserRound } from "lucide-react";
import { sameProvider } from "@/lib/care-names";
import { api } from "@/lib/client";
import type { InjuryRecords as Records } from "@/lib/injury";
import type { MissingItem } from "@/lib/missing-records";
import { groupLines, joinLetters, requestFor, type LetterTo } from "@/lib/request-items";
import { answerDays, NEW_LIMIT_FROM, type LetterKind } from "@/lib/request-letters";
import type { RecordRequest, RequestStart } from "@/lib/request-store";
import { showDay, today } from "@/lib/typed-day";
import { Choices } from "./Choices";
import { confirmBox } from "./Confirm";
import { DateField } from "./DateField";
import { badDate } from "./InjuryFields";
import { CheckList, Wizard, type WizardStep } from "./Wizard";

const NAME_MAX = 200;
const ADDRESS_MAX = 600;
const ADDRESS_ROWS = 4;
const KIND_LABEL: Record<LetterKind, string> = { firm: "Your firm", patient: "Your client" };

export type RequestSetup = { matterId: string; records: Records; start: RequestStart };

type Care = { patient: string; born_on: string; care_from: string; care_to: string };
type From = { reply_to: string; signer: string };
type Place = { provider: string; address: string };

function KindField({ value, onChange }: { value: LetterKind; onChange: (kind: LetterKind) => void }) {
  const days = answerDays("patient", today());
  return (
    <>
      <Choices
        label="Who asks"
        value={value}
        onChange={onChange}
        options={[
          { value: "firm", label: "Your firm, with a signed authorization", hint: `HIPAA sets no time limit for these, so the letter asks for a reply in ${answerDays("firm", today())} days.`, icon: Building2 },
          { value: "patient", label: "Your client, for their own records", hint: `Providers have up to ${days} days to act, and can only charge for copying, supplies and postage. The copy goes to your client.`, icon: UserRound },
        ]}
      />
      {today() < NEW_LIMIT_FROM && <p className="hint request-note">A new HIPAA rule shortens the client&apos;s limit to 15 days on {showDay(NEW_LIMIT_FROM)}. Letters sent from that day on use it.</p>}
    </>
  );
}

function CareFields({ value, onChange }: { value: Care; onChange: (value: Care) => void }) {
  const set = (k: keyof Care) => (v: string) => onChange({ ...value, [k]: v });
  return (
    <>
      <div className="pair">
        <div className="field">
          <label htmlFor="request-patient">Patient&apos;s full name</label>
          <input id="request-patient" type="text" maxLength={NAME_MAX} value={value.patient} onChange={(e) => set("patient")(e.target.value)} autoComplete="off" aria-required="true" />
        </div>
        <div className="field">
          <label htmlFor="request-born">Date of birth</label>
          <DateField id="request-born" value={value.born_on} onChange={set("born_on")} />
        </div>
      </div>
      <div className="pair">
        <div className="field">
          <label htmlFor="request-care-from">Care from</label>
          <DateField id="request-care-from" value={value.care_from} onChange={set("care_from")} />
        </div>
        <div className="field">
          <label htmlFor="request-care-to">Care up to</label>
          <DateField id="request-care-to" value={value.care_to} onChange={set("care_to")} />
          <span className="hint">Leave this blank for &quot;to the present&quot;.</span>
        </div>
      </div>
    </>
  );
}
const careProblem = (c: Care) =>
  (c.patient.trim() ? "" : "Please add the patient's name.") ||
  badDate(c.born_on, "The date of birth") ||
  badDate(c.care_from, "The first date of care") ||
  badDate(c.care_to, "The last date of care") ||
  (c.care_from && c.care_to && c.care_from > c.care_to ? "The dates of care end before they start." : "");

type TextProps = { value: string; onChange: (value: string) => void };
function AddressField({ id, value, onChange }: TextProps & { id: string }) {
  return (
    <div className="field">
      <label htmlFor={id}>Address or fax for records requests</label>
      <textarea id={id} rows={3} maxLength={ADDRESS_MAX} value={value} onChange={(e) => onChange(e.target.value)} placeholder={"Medical Records\n100 Main Street, Portland, OR 97201"} />
    </div>
  );
}

function PlaceFields({ id, value, onChange }: { id: string; value: Place; onChange: (value: Place) => void }) {
  return (
    <>
      <div className="field">
        <label htmlFor={`${id}-name`}>Provider</label>
        <input id={`${id}-name`} type="text" maxLength={NAME_MAX} value={value.provider} onChange={(e) => onChange({ ...value, provider: e.target.value })} placeholder="e.g. Bay Neurology Group" autoComplete="off" aria-required="true" />
      </div>
      <AddressField id={`${id}-address`} value={value.address} onChange={(address) => onChange({ ...value, address })} />
    </>
  );
}

function ReplyField({ kind, value, onChange }: TextProps & { kind: LetterKind }) {
  const firm = kind === "firm";
  return (
    <div className="field">
      <label htmlFor="request-reply">{firm ? "Your firm's name and address" : "Your client's name and address"}</label>
      <textarea id="request-reply" rows={ADDRESS_ROWS} maxLength={ADDRESS_MAX} value={value} onChange={(e) => onChange(e.target.value)} placeholder={firm ? "Reyes Law Group\n1 Court Square, Portland, OR 97201\nrecords@example.com" : "Dana Reyes\n5 Elm Street, Portland, OR 97201"} />
      <span className="hint">This goes at the top of the letter, and it&apos;s where the records come back to.</span>
    </div>
  );
}

function FromFields({ kind, value, onChange }: { kind: LetterKind; value: From; onChange: (value: From) => void }) {
  return (
    <>
      <ReplyField kind={kind} value={value.reply_to} onChange={(reply_to) => onChange({ ...value, reply_to })} />
      <div className="field">
        <label htmlFor="request-signer">Who signs it</label>
        <input id="request-signer" type="text" maxLength={NAME_MAX} value={value.signer} onChange={(e) => onChange({ ...value, signer: e.target.value })} autoComplete="off" />
      </div>
    </>
  );
}

const keyOf = (m: MissingItem) => m.keys[0];

/** Pick missing records, one box each, under the provider who would have them. */
function PickRecords({ lines, picked, onChange }: { lines: MissingItem[]; picked: ReadonlySet<string>; onChange: (picked: Set<string>) => void }) {
  const toggle = (key: string) => onChange(new Set(picked.has(key) ? [...picked].filter((k) => k !== key) : [...picked, key]));
  return (
    <div className="pick-groups">
      {groupLines(lines).map((g) => (
        <fieldset key={keyOf(g.lines[0])} className="pick-group">
          <legend>{g.provider || "No provider named"}</legend>
          {g.lines.map((m) => (
            <label key={keyOf(m)} className={`share-option ${picked.has(keyOf(m)) ? "on" : ""}`}>
              <input type="checkbox" checked={picked.has(keyOf(m))} onChange={() => toggle(keyOf(m))} data-testid="request-pick" />
              <span>
                <b>{m.title}</b>
                <span className="muted small">{m.ask}.</span>
              </span>
            </label>
          ))}
        </fieldset>
      ))}
    </div>
  );
}

const letters = (n: number) => `${n} ${n === 1 ? "letter" : "letters"}`;

/** The steps that turn missing records into one letter per provider. "first" is the line someone started from. */
export function useRequest({ matterId, records, start }: RequestSetup, first: MissingItem | null, onDone: () => void) {
  const router = useRouter();
  const open = records.missing.filter((m) => !requestFor(records.requests, m));
  const asked = records.missing.length - open.length;
  // A line that names nobody needs a person to say who to ask, so it is left for them to pick.
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set((first ? [first] : open.filter((m) => m.provider)).map(keyOf)));
  const [kind, setKind] = useState<LetterKind>("firm");
  const [care, setCare] = useState<Care>({ patient: start.patient, born_on: start.born_on, care_from: start.care_from, care_to: "" });
  const [typed, setTyped] = useState<Partial<Record<LetterKind, From>>>({});
  const [places, setPlaces] = useState<Record<string, Place>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const groups = groupLines(open.filter((m) => picked.has(keyOf(m)))).map((g) => {
    const id = keyOf(g.lines[0]);
    const known = { provider: g.provider, address: (g.provider && start.addresses.find((a) => sameProvider(a.provider, g.provider))?.address) || "" };
    return { ...g, id, to: places[id] ?? known };
  });
  const ready: LetterTo<MissingItem>[] = joinLetters(groups.map((g) => ({ ...g.to, lines: g.lines })));
  const from: From = typed[kind] ?? { ...start.from[kind], signer: start.from[kind].signer || (kind === "patient" ? care.patient : "") };

  async function save() {
    setBusy(true);
    setError("");
    try {
      await api(`/api/matters/${matterId}/requests`, { body: { kind, ...care, ...from, letters: ready.map((l) => ({ provider: l.provider, address: l.address, lines: l.lines.map(keyOf) })) } });
      onDone();
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const steps: WizardStep[] = [
    {
      name: "Records",
      title: "What do you want to ask for?",
      hint: `Whitlock writes one letter for each provider.${asked ? ` ${asked === 1 ? "One record is" : `${asked} records are`} already in a request, so ${asked === 1 ? "it isn't" : "they aren't"} listed here.` : ""}`,
      check: () => (ready.length ? "" : "Please pick at least one record."),
      body: <PickRecords lines={open} picked={picked} onChange={setPicked} />,
    },
    { name: "Who asks", title: "Who is asking for them?", hint: "The two kinds of letter follow different HIPAA rules, so this changes the wording.", body: <KindField value={kind} onChange={setKind} /> },
    { name: "Patient", title: "Whose records are they?", hint: "Providers use these details to find the right chart.", check: () => careProblem(care), body: <CareFields value={care} onChange={setCare} /> },
    {
      name: "Providers",
      title: ready.length === 1 ? "Where should the letter go?" : "Where should each letter go?",
      hint: "Records offices often have their own address or fax number, so it helps to check with the provider first. You can add it later if you don't have it yet.",
      check: () => (groups.every((g) => g.to.provider.trim()) ? "" : "Please add a name for each provider."),
      body: groups.map((g, i) => (
        <section key={g.id} className="request-place" aria-label={g.to.provider || `Letter ${i + 1}`}>
          <PlaceFields id={`request-place-${i}`} value={g.to} onChange={(to) => setPlaces({ ...places, [g.id]: to })} />
          <p className="hint">Asks for: {g.lines.map((m) => m.ask).join("; ")}.</p>
        </section>
      )),
    },
    { name: "Reply to", title: "Where should the records come back to?", hint: "Whitlock remembers this for your next letter.", body: <FromFields kind={kind} value={from} onChange={(f) => setTyped({ ...typed, [kind]: f })} /> },
    {
      name: "Check",
      title: ready.length === 1 ? "Your letter is ready to write" : `Your ${letters(ready.length)} are ready to write`,
      hint: "They're saved as drafts. Whitlock never sends them, so please have a lawyer read each one before it goes out.",
      body: (go) => (
        <CheckList
          go={go}
          rows={[
            { step: "Who asks", label: "Asked by", value: KIND_LABEL[kind] },
            { step: "Patient", label: "Patient", value: [care.patient, care.born_on && `born ${showDay(care.born_on)}`].filter(Boolean).join(", ") },
            { step: "Patient", label: "Dates of care", value: care.care_from || care.care_to ? `${showDay(care.care_from) || "The start"} to ${showDay(care.care_to) || "the present"}` : "" },
            ...ready.map((l, i) => ({ step: "Providers", label: `Letter ${i + 1}`, value: <LetterRow letter={l} /> })),
            { step: "Reply to", label: "Reply to", value: from.reply_to && <span className="pre-line">{from.reply_to}</span> },
            { step: "Reply to", label: "Signed by", value: from.signer },
          ]}
        />
      ),
    },
  ];
  return { steps, save, busy, error, finish: ready.length === 1 ? "Write the letter" : `Write ${letters(ready.length)}` };
}

function LetterRow({ letter }: { letter: LetterTo<MissingItem> }) {
  return (
    <>
      <b>{letter.provider}</b>
      <ul className="request-asks">
        {letter.lines.map((m) => (
          <li key={keyOf(m)}>{m.ask}.</li>
        ))}
      </ul>
      {!letter.address && <span className="muted small">No address yet</span>}
    </>
  );
}

export function RequestWizard({ setup, onClose, onDone }: { setup: RequestSetup; onClose: () => void; onDone: () => void }) {
  const { steps, save, busy, error, finish } = useRequest(setup, null, onDone);
  return <Wizard title="Request records" finish={finish} finishing="Writing..." busy={busy} error={error} onFinish={() => void save()} onClose={onClose} figure="sorter" data-testid="request-form" steps={steps} />;
}

/** Change a draft's details. The letter is written again from them. */
export function EditRequest({ request: r, onSave, busy, error, onClose }: { request: RecordRequest; onSave: (body: Record<string, unknown>) => void; busy: boolean; error: string; onClose: () => void }) {
  const [kind, setKind] = useState(r.kind);
  const [care, setCare] = useState<Care>({ patient: r.patient, born_on: r.born_on ?? "", care_from: r.care_from ?? "", care_to: r.care_to ?? "" });
  const [place, setPlace] = useState<Place>({ provider: r.provider, address: r.address });
  const [from, setFrom] = useState<From>({ reply_to: r.reply_to, signer: r.signer });
  // The other kind of letter comes from someone else, so the old address and name can't stay on it.
  const changeKind = (next: LetterKind) => {
    setKind(next);
    setFrom(next === r.kind ? { reply_to: r.reply_to, signer: r.signer } : { reply_to: "", signer: next === "patient" ? care.patient : "" });
  };
  const save = async () => {
    if (r.letter !== null && !(await confirmBox("You changed this letter's wording. Saving new details writes it again, so your wording will be lost.", "Write it again"))) return;
    onSave({ action: "edit", kind, ...care, ...place, ...from });
  };
  return (
    <Wizard
      title="Edit the request"
      editing
      finish="Save"
      finishing="Saving..."
      busy={busy}
      error={error}
      onFinish={() => void save()}
      onClose={onClose}
      figure="sorter"
      data-testid="request-edit-form"
      steps={[
        { name: "Provider", title: "Where should the letter go?", check: () => (place.provider.trim() ? "" : "Please add the provider's name."), body: <PlaceFields id="request-place" value={place} onChange={setPlace} /> },
        { name: "Who asks", title: "Who is asking for them?", hint: "If you change this, please add the new reply address in the last step.", body: <KindField value={kind} onChange={changeKind} /> },
        { name: "Patient", title: "Whose records are they?", check: () => careProblem(care), body: <CareFields value={care} onChange={setCare} /> },
        { name: "Reply to", title: "Where should the records come back to?", body: <FromFields kind={kind} value={from} onChange={setFrom} /> },
      ]}
    />
  );
}

/** Fill in what was blank when the first letter went out, so the second one has it. */
export function FillRequest({ request: r, onSave, busy, error, onClose }: { request: RecordRequest; onSave: (body: Record<string, unknown>) => void; busy: boolean; error: string; onClose: () => void }) {
  const [typed, setTyped] = useState({ address: "", reply_to: "", born_on: "" });
  const set = (k: keyof typeof typed) => (v: string) => setTyped({ ...typed, [k]: v });
  return (
    <Wizard
      title="Add missing details"
      finish="Save"
      finishing="Saving..."
      busy={busy}
      error={error}
      onFinish={() => onSave(typed)}
      onClose={onClose}
      steps={[
        {
          name: "Details",
          title: "What was left blank?",
          hint: "These go on the second letter, and on Whitlock's copy of the first.",
          check: () => (Object.values(typed).some((v) => v.trim()) ? "" : "Please add at least one detail.") || badDate(typed.born_on, "The date of birth"),
          body: (
            <>
              {!r.address && <AddressField id="request-fill-address" value={typed.address} onChange={set("address")} />}
              {!r.reply_to && <ReplyField kind={r.kind} value={typed.reply_to} onChange={set("reply_to")} />}
              {!r.born_on && (
                <div className="field">
                  <label htmlFor="request-born">Date of birth</label>
                  <DateField id="request-born" value={typed.born_on} onChange={set("born_on")} />
                </div>
              )}
            </>
          ),
        },
      ]}
    />
  );
}
