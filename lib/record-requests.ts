import "server-only";
import { audit } from "./audit";
import { isUuid, type Db } from "./db";
import { BAD_REQUEST, HttpError, notFound, str } from "./errors";
import { requireInjuryCase } from "./injury";
import { dateField } from "./money-field";
import { newItem, requestFor, statusNow, waiting, type RequestItem } from "./request-items";
import { dueFor, LETTER_KINDS, letterBody, secondBody, SECOND_DAYS, type LetterFields } from "./request-letters";
import { findRequest, gapsOf, listRequests, saveItems, type RecordRequest } from "./request-store";
import { moveDay } from "./typed-day";

// What people do with a records request: write one letter per provider, change it, mark it sent, and
// say what came back. Whitlock never sends a letter itself.

const CONFLICT = 409;
const NAME_MAX = 200;
const ADDRESS_MAX = 600;
const LETTER_MAX = 20_000;
const NOTE_MAX = 500;
const LETTERS_MAX = 50;
const ISO_LEN = 10;

const refuse = (message: string) => new HttpError(BAD_REQUEST, message);
/** Tomorrow in UTC, so a date typed as "today" is fine in every time zone. */
const latestToday = () => moveDay(new Date().toISOString().slice(0, ISO_LEN), { days: 1 });

type Shared = Pick<LetterFields, "kind" | "patient" | "born_on" | "care_from" | "care_to" | "reply_to" | "signer">;
type Body = Record<string, unknown>;

/** The details every letter in one go shares, checked. */
function sharedFields(body: Body): Shared {
  const kind = LETTER_KINDS.find((k) => k === body.kind);
  if (!kind) throw refuse("Pick who is asking for the records.");
  const f = {
    kind,
    patient: str(body.patient, "Patient's name", NAME_MAX),
    born_on: dateField(body.born_on, "Date of birth"),
    care_from: dateField(body.care_from, "The first date of care"),
    care_to: dateField(body.care_to, "The last date of care"),
    reply_to: str(body.reply_to ?? "", "The reply address", ADDRESS_MAX, false),
    signer: str(body.signer ?? "", "Who signs", NAME_MAX, false),
  };
  if (f.born_on && f.born_on > latestToday()) throw refuse("The date of birth can't be in the future.");
  if (f.care_from && f.care_to && f.care_from > f.care_to) throw refuse("The dates of care end before they start.");
  return f;
}

const place = (v: Body) => ({ provider: str(v.provider, "The provider's name", NAME_MAX), address: str(v.address ?? "", "The provider's address", ADDRESS_MAX, false) });

type Letter = { provider: string; address: string; lines: string[] };
function lettersField(value: unknown): Letter[] {
  const list = Array.isArray(value) ? value.filter((v): v is Body => typeof v === "object" && v !== null) : [];
  const letters = list.map((v) => ({ v, lines: Array.isArray(v.lines) ? v.lines.filter((l): l is string => typeof l === "string") : [] }));
  if (!letters.length || letters.some((l) => !l.lines.length)) throw refuse("Pick at least one missing record for each letter.");
  if (letters.length > LETTERS_MAX) throw refuse(`You can write up to ${LETTERS_MAX} letters at a time.`);
  return letters.map(({ v, lines }) => ({ ...place(v), lines }));
}

/** Write one draft letter per provider. Each line is named by one of its keys, and must still be on the missing list. */
export async function createRequests(db: Db, orgId: string, userId: string, matterId: string, body: Body): Promise<string[]> {
  await requireInjuryCase(db, userId, matterId, "edit");
  const letters = lettersField(body.letters);
  const shared = sharedFields(body);
  // Two people asking at once would write the same letter twice, so the second one waits here.
  await db.query("SELECT 1 FROM injury_cases WHERE matter_id = $1 FOR UPDATE", [matterId]);
  const gaps = await gapsOf(db, matterId);
  if (!gaps) throw refuse("Pick a Vault for this case's records first.");
  const requests = await listRequests(db, matterId, gaps);
  const lineFor = (key: string) => {
    const line = gaps.missing.find((m) => m.keys.includes(key));
    if (!line) throw refuse("One of these lines has changed since you opened the list. Please refresh the page and try again.");
    const mine = requestFor(requests, line);
    if (mine) throw refuse(`You've already asked ${mine.provider} for this: ${line.title}.`);
    return line;
  };
  const wanted = letters.map((l) => ({ ...l, lines: [...new Set(l.lines.map(lineFor))] }));
  const all = wanted.flatMap((l) => l.lines);
  if (new Set(all).size < all.length) throw refuse("One missing record is in two letters. Please leave it in one of them.");
  return wanted.reduce<Promise<string[]>>(async (prev, l) => {
    const ids = await prev;
    const r = await db.query<{ id: string }>(
      `INSERT INTO record_requests (org_id, matter_id, kind, provider, address, patient, born_on, care_from, care_to, reply_to, signer, items, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING id`,
      [orgId, matterId, shared.kind, l.provider, l.address, shared.patient, shared.born_on, shared.care_from, shared.care_to, shared.reply_to, shared.signer, JSON.stringify(l.lines.map(newItem)), userId],
    );
    await audit(db, orgId, userId, "request.drafted", l.provider, { matterId, requestId: r.rows[0].id });
    return [...ids, r.rows[0].id];
  }, Promise.resolve([]));
}

type Change = { set: Record<string, unknown>; audit: string; detail?: Record<string, unknown> };
type Action = (r: RecordRequest, body: Body) => Change;

/** The details someone typed for the blanks. Anything already filled in was sent that way, so it stays. */
function filledBlanks(r: RecordRequest, body: Body): Record<string, unknown> {
  const typed = {
    born_on: dateField(body.born_on, "Date of birth"),
    reply_to: str(body.reply_to ?? "", "The reply address", ADDRESS_MAX, false),
    address: str(body.address ?? "", "The provider's address", ADDRESS_MAX, false),
  };
  if (typed.born_on && typed.born_on > latestToday()) throw refuse("The date of birth can't be in the future.");
  const filled = Object.entries(typed).filter(([k, v]) => v && !r[k as keyof typeof typed]);
  if (!filled.length) throw refuse("Add at least one of the missing details.");
  return Object.fromEntries(filled);
}

const isDraft = (r: RecordRequest) => {
  if (r.status !== "draft") throw refuse("This letter was already sent, so it stays as it was.");
};
const isOut = (r: RecordRequest) => {
  if (r.status !== "sent" && r.status !== "part") throw refuse("This works once the letter is sent, while you're waiting for an answer.");
};
/** The day a letter went out, and the day an answer is due. */
function sentDates(body: Body, first: string, due: (on: string) => string): { on: string; due: string } {
  const on = dateField(body.on, "The date you sent it");
  if (!on) throw refuse("Add the date you sent it.");
  if (on > latestToday()) throw refuse("The date you sent it can't be in the future.");
  if (first && on < first) throw refuse("The second letter can't go out before the first one.");
  const dueOn = dateField(body.due, "The due date") ?? due(on);
  if (dueOn < on) throw refuse("The due date can't be before the day you sent it.");
  return { on, due: dueOn };
}
const nothingLeft = (r: RecordRequest) => {
  if (!r.items.some(waiting)) throw refuse("Everything in this letter is already in the file or marked as not needed.");
};

/** Mark which items came. What a person says stands until they change it. */
function markArrived(items: RequestItem[], picked: unknown): RequestItem[] {
  const list = Array.isArray(picked) ? picked : [];
  if (!list.every((n) => Number.isInteger(n) && n >= 0 && n < items.length)) throw refuse("Pick what arrived from the list.");
  return items.map((item, i) => {
    if (item.state === "dropped") return item;
    if (list.includes(i)) return item.state === "in" ? item : { ...item, state: "in", left: "", byHand: true };
    if (item.state !== "in") return item;
    return { ...item, state: "open", left: "", byHand: !item.byHand };
  });
}

const ACTIONS: Record<string, Action> = {
  edit: (r, body) => {
    isDraft(r);
    return { set: { ...sharedFields(body), ...place(body), letter: null }, audit: "request.edited" };
  },
  letter: (r, body) => {
    const text = str(body.text ?? "", "The letter", LETTER_MAX, false) || null;
    if (body.second !== true) {
      isDraft(r);
      return { set: { letter: text }, audit: "request.edited" };
    }
    isOut(r);
    if (r.second_sent_on) throw refuse("The second letter was already sent, so it stays as it was.");
    return { set: { second_letter: text }, audit: "request.edited" };
  },
  // A second letter needs the address even when the first went out without one here.
  fill: (r, body) => {
    isOut(r);
    return { set: filledBlanks(r, body), audit: "request.edited" };
  },
  sent: (r, body) => {
    if (r.status !== "draft") throw refuse("This letter was already sent.");
    nothingLeft(r);
    const { on, due } = sentDates(body, "", (day) => dueFor(r.kind, day));
    return { set: { status: "sent", sent_on: on, due_on: due, letter: r.letter ?? letterBody(r, on) }, audit: "request.sent", detail: { on, due } };
  },
  // Puts a letter marked as sent by mistake back to a draft.
  draft: (r) => {
    if (r.status !== "sent" || r.second_sent_on) throw refuse("Only a letter with no answer yet can go back to a draft.");
    return { set: { status: "draft", sent_on: null, due_on: null, letter: null, second_letter: null }, audit: "request.unsent" };
  },
  due: (r, body) => {
    isOut(r);
    const due = dateField(body.due, "The due date");
    const from = r.second_sent_on ?? r.sent_on ?? "";
    if (!due) throw refuse("Add a due date.");
    if (due < from) throw refuse("The due date can't be before the day you sent it.");
    return { set: { due_on: due }, audit: "request.due_changed", detail: { due } };
  },
  arrived: (r, body) => {
    if (r.status === "draft") throw refuse("Mark the letter as sent first.");
    const items = markArrived(r.items, body.items);
    const status = statusNow(r.status, items);
    return { set: { items, status, ...(status === "refused" ? {} : { note: "" }) }, audit: status === "received" ? "request.received" : "request.updated" };
  },
  refused: (r, body) => {
    isOut(r);
    const note = str(body.note, "What they said", NOTE_MAX);
    return { set: { status: "refused", note }, audit: "request.refused", detail: { note } };
  },
  waiting: (r) => {
    if (r.status !== "refused") throw refuse("This request isn't marked as refused.");
    return { set: { status: statusNow("sent", r.items), note: "" }, audit: "request.updated" };
  },
  second_sent: (r, body) => {
    isOut(r);
    if (r.second_sent_on) throw refuse("The second letter was already sent.");
    nothingLeft(r);
    const first = r.sent_on ?? "";
    const { on, due } = sentDates(body, first, (day) => moveDay(day, { days: SECOND_DAYS }));
    return { set: { second_sent_on: on, due_on: due, second_letter: r.second ?? secondBody(r, first) }, audit: "request.second_sent", detail: { on, due } };
  },
};

/** The request, or a 404 when it is out of reach. */
export async function requireRequest(db: Db, userId: string, id: string, need: "see" | "edit"): Promise<RecordRequest> {
  const r = isUuid(id) ? await findRequest(db, id) : null;
  if (!r) throw notFound("Request");
  await requireInjuryCase(db, userId, r.matter_id, need);
  return r;
}

/** The request as it stands now. */
export async function currentRequest(db: Db, r: RecordRequest): Promise<RecordRequest> {
  const gaps = await gapsOf(db, r.matter_id);
  return (gaps && (await listRequests(db, r.matter_id, gaps)).find((x) => x.id === r.id)) || r;
}

/** Do one thing to a request. "revision" is the one the person was looking at. */
export async function changeRequest(db: Db, orgId: string, userId: string, id: string, body: Body): Promise<void> {
  const seen = await requireRequest(db, userId, id, "edit");
  const saved = (await findRequest(db, id, true)) ?? seen;
  if (saved.revision !== Number(body.revision)) throw new HttpError(CONFLICT, "Someone else changed this request. Please refresh the page to see it as it is now.");
  const act = typeof body.action === "string" && Object.hasOwn(ACTIONS, body.action) ? ACTIONS[body.action] : null;
  if (!act) throw refuse("Pick what to do with this request.");
  const now = await currentRequest(db, saved);
  const change = act(now, body);
  // The items on file may be behind what the page showed, so they are saved along with the change.
  await saveItems(db, now);
  const set = Object.entries(change.set).map(([k, v]) => [k, k === "items" ? JSON.stringify(v) : v] as const);
  // Column names come from ACTIONS above, never from the request.
  await db.query(`UPDATE record_requests SET ${set.map(([k], i) => `${k} = $${i + 2}`).join(", ")}, revision = revision + 1, updated_at = now() WHERE id = $1`, [id, ...set.map(([, v]) => v)]);
  await saveItems(db, await currentRequest(db, now));
  await audit(db, orgId, userId, change.audit, now.provider, { matterId: now.matter_id, requestId: id, ...change.detail });
}

/** Delete a draft. A letter that was sent is part of the file, so it stays. */
export async function deleteRequest(db: Db, orgId: string, userId: string, id: string): Promise<void> {
  const r = await requireRequest(db, userId, id, "edit");
  if (r.status !== "draft") throw refuse("This letter was already sent, so it stays in the case.");
  await db.query("DELETE FROM record_requests WHERE id = $1", [id]);
  await audit(db, orgId, userId, "request.deleted", r.provider, { matterId: r.matter_id });
}
