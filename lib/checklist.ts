import "server-only";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { asData, AiError, aiMode, checkStop, claude, escapeAttr, FALLBACK_BETA, friendly, MODEL } from "./ai";
import { requireDoc } from "./access";
import { audit } from "./audit";
import { isUuid, withOrg, type Db } from "./db";
import { BAD_REQUEST, HttpError, notFound, str } from "./errors";
import { withFirm } from "./firm-profile";
import { guardUsage, trackUsage } from "./usage";

// Closing checklist: from a purchase agreement, every document to deliver, signature, consent,
// filing, payment and condition, with who is responsible and the section that requires it.
// The team then tracks each item's status in an editable table.

export const ITEM_KINDS = ["document", "signature", "consent", "filing", "payment", "condition"] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];
export const ITEM_STATUSES = ["open", "requested", "received", "done", "waived"] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

export type FoundItem = { item: string; kind: ItemKind; party: string; section: string; quote: string };
export type ChecklistItem = FoundItem & { id: string; seq: number; page: number | null; status: ItemStatus; notes: string; edited_by: string | null };
export type Checklist = { id: string; document_id: string; vault_id: string; filename: string; title: string; created_at: Date; items: ChecklistItem[] };

const MAX_TOKENS = 16_000;
/** About 25 pages go to the AI at a time, so its list has room for every item in them. */
const PART_CHARS = 80_000;
/** Each part repeats the end of the one before, so an item that crosses the cut is read whole. */
const OVERLAP_CHARS = 2_000;
const PARALLEL = 4;
const ITEM_MAX = 300;
const PARTY_MAX = 80;
const SECTION_MAX = 40;
const QUOTE_MAX = 600;
const NOTES_MAX = 1_000;
const TITLE_MAX = 200;
/** Enough of a quote to find its page. */
const FIND_CHARS = 60;
const MIN_LINE = 12;

// ---------------------------------------------------------------------------
// Finding the items
// ---------------------------------------------------------------------------

/** Words that mark each kind of item, checked in this order. */
const KIND_WORDS: [ItemKind, string[]][] = [
  ["filing", ["filing", "hsr act", "file with", "registration", "certificate of merger", "notification"]],
  ["consent", ["consent", "approval", "waiver", "estoppel", "release"]],
  ["payment", ["pay ", "payment", "wire transfer", "purchase price", "funds"]],
  ["signature", ["duly executed", "executed by", "signed by", "counterpart"]],
  ["document", ["certificate", "deliver", "copy of", "resignation", "good standing", "opinion", "agreement"]],
  ["condition", ["shall have been", "shall be true", "no injunction", "no order", "shall have performed", "material adverse"]],
];
const PARTIES = ["Buyer", "Purchaser", "Seller", "Sellers", "Company", "Parent", "Merger Sub", "Escrow Agent", "Sellers' Representative"];

// A section number at the start of a line. Matches "Section 7.2" and "7.2 Conditions"; rejects "page 7".
// https://regex101.com/?regex=%5E%5Cs*(%3F%3ASection%5Cs%2B)%3F(%5Cd%2B(%3F%3A%5C.%5Cd%2B)%2B)&flags=i&testString=Section%207.2
const SECTION_RE = /^\s*(?:Section\s+)?(\d+(?:\.\d+)+)/i;
// A list letter at the start of a line. Matches "(a) " and "(iv) "; rejects "a) ".
// https://regex101.com/?regex=%5E%5Cs*%5C((%5Ba-z%5D%7B1%2C4%7D)%5C)%5Cs*&flags=i&testString=(a)%20the%20Escrow%20Agreement
const LETTER_RE = /^\s*\(([a-z]{1,4})\)\s*/i;

// The end of a list line. Matches "; and" in "Seller; and" and "." in "Buyer."; rejects "Buyer".
// https://regex101.com/?regex=%5B%3B.%5D%5Cs*(%3F%3Aand%7Cor)%3F%5Cs*%24&flags=i&testString=Seller%3B%20and
const LINE_END_RE = /[;.]\s*(?:and|or)?\s*$/i;

function kindOf(text: string): ItemKind | null {
  const low = text.toLowerCase();
  return KIND_WORDS.find(([, words]) => words.some((w) => low.includes(w)))?.[0] ?? null;
}

/** Lead-in words that make its party the one who acts on every line under it. */
const ACTS = ["shall deliver", "shall pay", "shall provide", "shall furnish", "will deliver", "will pay"];

/** The party who acts: named in a lead-in like "Seller shall deliver", or else the first party in the line. */
function partyOf(line: string, leadIn: string): string {
  const first = (text: string) =>
    PARTIES.map((p) => ({ p, at: text.indexOf(p) }))
      .filter((x) => x.at >= 0)
      .sort((a, b) => a.at - b.at || b.p.length - a.p.length)[0]?.p ?? "";
  const lead = leadIn.toLowerCase();
  return (ACTS.some((a) => lead.includes(a)) && first(leadIn)) || first(line);
}

/** Rules used when there is no API key, and in tests: each lettered line in a section is an item. */
export function demoChecklist(text: string): FoundItem[] {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const walk = lines.reduce<{ section: string; leadIn: string; items: FoundItem[] }>(
    (acc, line) => {
      const sec = line.match(SECTION_RE);
      if (sec) return { ...acc, section: sec[1], leadIn: line };
      const letter = line.match(LETTER_RE);
      if (!letter || !acc.section || line.length < MIN_LINE) return acc;
      const body = line.slice(letter[0].length).replace(LINE_END_RE, "").trim();
      const kind = kindOf(body) ?? kindOf(acc.leadIn) ?? (acc.leadIn.toLowerCase().includes("condition") ? "condition" : null);
      if (!kind) return acc;
      const item = { item: body.charAt(0).toUpperCase() + body.slice(1), kind, party: partyOf(body, acc.leadIn), section: `${acc.section}(${letter[1]})`, quote: line };
      return { ...acc, items: [...acc.items, item] };
    },
    { section: "", leadIn: "", items: [] },
  );
  return walk.items;
}

const ChecklistSchema = z.object({
  items: z.array(
    z.object({
      item: z.string().describe("What must happen or be delivered, in a short line."),
      kind: z.enum(ITEM_KINDS),
      party: z.string().describe("Who is responsible, by the agreement's defined term, like Seller or Buyer. Empty if nobody is named."),
      section: z.string().describe("The section that requires it, like 7.2(c)."),
      quote: z.string().describe("The exact words of the agreement that require it."),
    }),
  ),
});

/** The agreement in parts that each fit in one AI call, cut at the end of a line when there is one. */
export function partsOf(text: string): string[] {
  const parts: string[] = [];
  let start = 0;
  while (start + PART_CHARS < text.length) {
    const line = text.lastIndexOf("\n", start + PART_CHARS);
    const end = line > start + PART_CHARS / 2 ? line : start + PART_CHARS;
    parts.push(text.slice(start, end));
    start = end - OVERLAP_CHARS;
  }
  return [...parts, text.slice(start)];
}

/** Letters and digits only, so the same words match whatever their spacing and punctuation. */
const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** One list from every part. An item two parts both found, in the text they share, is kept once. */
export function mergeItems(lists: FoundItem[][]): FoundItem[] {
  const same = (a: FoundItem, b: FoundItem) =>
    plain(a.section) === plain(b.section) && (plain(a.item) === plain(b.item) || (plain(a.quote) !== "" && plain(a.quote) === plain(b.quote) && a.kind === b.kind));
  return lists.reduce((all, list, i) => {
    const before = i ? lists[i - 1] : [];
    return [...all, ...list.filter((x) => !before.some((y) => same(x, y)))];
  }, []);
}

async function claudeChecklist(filename: string, text: string): Promise<FoundItem[]> {
  const parts = partsOf(text);
  const lists: FoundItem[][] = [];
  let next = 0;
  const worker = async () => {
    while (next < parts.length) {
      const i = next++;
      lists[i] = await claudePart(filename, parts[i], parts.length > 1 ? `This is part ${i + 1} of ${parts.length} of the agreement. List the items in this part. The other parts are read separately.` : "");
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALLEL, parts.length) }, worker));
  return mergeItems(lists);
}

async function claudePart(filename: string, text: string, note: string): Promise<FoundItem[]> {
  try {
    await guardUsage();
    const res = await claude().beta.messages.parse({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      output_config: { effort: "medium", format: betaZodOutputFormat(ChecklistSchema) },
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      system: await withFirm(
        "You build closing checklists from purchase agreements. List every item needed to close: each document to deliver, each signature, " +
          "each third-party consent, each government filing, each payment and each closing condition. Give who is responsible and the exact section " +
          "(with its letter, like 7.2(c)), and quote the words that require it. One line per item. Do not skip items in schedules or exhibits that the closing sections name.",
      ),
      messages: [{ role: "user", content: `<agreement name="${escapeAttr(filename)}">\n${asData(text)}\n</agreement>${note ? `\n${note}` : ""}` }],
    });
    await trackUsage(res.usage);
    checkStop(res.stop_reason);
    if (!res.parsed_output) throw new AiError("The AI did not return a checklist.");
    return res.parsed_output.items;
  } catch (err) {
    friendly(err);
  }
}

export async function findItems(filename: string, pages: string[]): Promise<FoundItem[]> {
  const text = pages.join("\n");
  const found = aiMode() === "demo" ? demoChecklist(text) : await claudeChecklist(filename, text);
  return found.map((i) => ({
    item: i.item.slice(0, ITEM_MAX),
    kind: i.kind,
    party: i.party.slice(0, PARTY_MAX),
    section: i.section.slice(0, SECTION_MAX),
    quote: i.quote.slice(0, QUOTE_MAX),
  }));
}

/** The page a quote is on, so the section link opens the right page. */
export function pageOf(quote: string, pages: string[]): number | null {
  const probe = quote.trim().slice(0, FIND_CHARS);
  const at = probe ? pages.findIndex((p) => p.includes(probe)) : -1;
  return at < 0 ? null : at + 1;
}

// ---------------------------------------------------------------------------
// Saving and editing
// ---------------------------------------------------------------------------

/** Build a checklist from a file the person can see, and save it. No database connection is held while the AI reads. */
export async function buildChecklist(orgId: string, userId: string, documentId: string): Promise<string> {
  const { doc, pages } = await withOrg(orgId, async (db) => ({
    doc: await requireDoc(db, userId, documentId, "see"),
    pages: (await db.query<{ text: string }>("SELECT text FROM document_pages WHERE document_id = $1 ORDER BY page_no", [documentId])).rows.map((p) => p.text),
  }));
  if (!pages.some((p) => p.trim())) throw new HttpError(BAD_REQUEST, "This file has no text to read yet.");
  const items = await findItems(doc.filename, pages);
  if (!items.length) throw new HttpError(BAD_REQUEST, "No closing items were found. Is this a purchase agreement?");
  return withOrg(orgId, async (db) => {
    // Checked again, because the AI can take minutes.
    await requireDoc(db, userId, documentId, "see");
    const id = await saveChecklist(db, orgId, userId, doc, items, pages);
    await audit(db, orgId, userId, "checklist.built", documentId, { checklistId: id, documentId });
    return id;
  });
}

async function saveChecklist(db: Db, orgId: string, userId: string, doc: { id: string; filename: string }, items: FoundItem[], pages: string[]): Promise<string> {
  const r = await db.query<{ id: string }>("INSERT INTO checklists (org_id, document_id, title, created_by) VALUES ($1, $2, $3, $4) RETURNING id", [
    orgId,
    doc.id,
    `Closing checklist: ${doc.filename}`.slice(0, TITLE_MAX),
    userId,
  ]);
  const id = r.rows[0].id;
  await db.query(
    `INSERT INTO checklist_items (org_id, checklist_id, seq, item, kind, party, section, quote, page)
     SELECT $1, $2, x.seq, x.item, x.kind, x.party, x.section, x.quote, x.page
       FROM unnest($3::int[], $4::text[], $5::text[], $6::text[], $7::text[], $8::text[], $9::int[]) AS x(seq, item, kind, party, section, quote, page)`,
    [
      orgId,
      id,
      items.map((_, k) => k),
      items.map((i) => i.item),
      items.map((i) => i.kind),
      items.map((i) => i.party),
      items.map((i) => i.section),
      items.map((i) => i.quote),
      items.map((i) => pageOf(i.quote, pages)),
    ],
  );
  return id;
}

/** A checklist and its items, if the person can see the agreement it came from. */
export async function getChecklist(db: Db, userId: string, id: string): Promise<Checklist> {
  const r = isUuid(id)
    ? await db.query<Omit<Checklist, "items">>(
        "SELECT c.id, c.document_id, d.vault_id, d.filename, c.title, c.created_at FROM checklists c JOIN documents d ON d.id = c.document_id WHERE c.id = $1",
        [id],
      )
    : null;
  const list = r?.rows[0];
  if (!list) throw notFound("Checklist");
  await requireDoc(db, userId, list.document_id, "see");
  const items = await db.query<ChecklistItem>(
    "SELECT id, seq, item, kind, party, section, quote, page, status, notes, edited_by FROM checklist_items WHERE checklist_id = $1 ORDER BY seq, item",
    [id],
  );
  return { ...list, items: items.rows };
}

export async function checklistsFor(db: Db, documentId: string): Promise<{ id: string; title: string; created_at: Date; items: number; closed: number }[]> {
  const r = await db.query<{ id: string; title: string; created_at: Date; items: number; closed: number }>(
    `SELECT c.id, c.title, c.created_at, count(i.id)::int AS items, count(i.id) FILTER (WHERE i.status IN ('done', 'waived'))::int AS closed
       FROM checklists c LEFT JOIN checklist_items i ON i.checklist_id = c.id
      WHERE c.document_id = $1 GROUP BY c.id ORDER BY c.created_at DESC`,
    [documentId],
  );
  return r.rows;
}

/** Changing a checklist needs edit rights on the agreement's Vault. */
async function requireEdit(db: Db, userId: string, checklistId: string): Promise<void> {
  const r = await db.query<{ document_id: string }>("SELECT document_id FROM checklists WHERE id = $1", [checklistId]);
  if (!r.rows[0]) throw notFound("Checklist");
  await requireDoc(db, userId, r.rows[0].document_id, "edit");
}

function pick<T extends string>(allowed: readonly T[], value: unknown, message: string): T {
  const found = allowed.find((a) => a === value);
  if (!found) throw new HttpError(BAD_REQUEST, message);
  return found;
}

function itemFields(body: Record<string, unknown>, partial: boolean): Partial<FoundItem & { status: ItemStatus; notes: string }> {
  const text = (k: string, label: string, max: number) => (body[k] === undefined && partial ? undefined : str(body[k], label, max, k === "item"));
  const kind = body.kind === undefined && partial ? undefined : pick(ITEM_KINDS, body.kind, "Pick a type.");
  const status = body.status === undefined ? undefined : pick(ITEM_STATUSES, body.status, "Pick a status.");
  return {
    item: text("item", "Item", ITEM_MAX),
    kind,
    party: text("party", "Responsible", PARTY_MAX),
    section: text("section", "Section", SECTION_MAX),
    notes: body.notes === undefined ? undefined : str(body.notes, "Notes", NOTES_MAX, false),
    status,
  };
}

export async function addItem(db: Db, orgId: string, userId: string, checklistId: string, body: Record<string, unknown>): Promise<string> {
  await requireEdit(db, userId, checklistId);
  const f = itemFields(body, false);
  const r = await db.query<{ id: string }>(
    `INSERT INTO checklist_items (org_id, checklist_id, seq, item, kind, party, section, notes, edited_by)
     VALUES ($1, $2, (SELECT COALESCE(max(seq), -1) + 1 FROM checklist_items WHERE checklist_id = $2), $3, $4, $5, $6, $7, $8) RETURNING id`,
    [orgId, checklistId, f.item, f.kind, f.party ?? "", f.section ?? "", f.notes ?? "", userId],
  );
  return r.rows[0].id;
}

export async function updateItem(db: Db, userId: string, itemId: string, body: Record<string, unknown>): Promise<ChecklistItem> {
  const r = isUuid(itemId) ? await db.query<{ checklist_id: string }>("SELECT checklist_id FROM checklist_items WHERE id = $1", [itemId]) : null;
  if (!r?.rows[0]) throw notFound("Item");
  await requireEdit(db, userId, r.rows[0].checklist_id);
  const f = itemFields(body, true);
  const u = await db.query<ChecklistItem>(
    `UPDATE checklist_items SET item = COALESCE($2, item), kind = COALESCE($3, kind), party = COALESCE($4, party), section = COALESCE($5, section),
            status = COALESCE($6, status), notes = COALESCE($7, notes), edited_by = $8, updated_at = now()
      WHERE id = $1 RETURNING id, seq, item, kind, party, section, quote, page, status, notes, edited_by`,
    [itemId, f.item ?? null, f.kind ?? null, f.party ?? null, f.section ?? null, f.status ?? null, f.notes ?? null, userId],
  );
  return u.rows[0];
}

export async function removeItem(db: Db, userId: string, itemId: string): Promise<void> {
  const r = isUuid(itemId) ? await db.query<{ checklist_id: string }>("SELECT checklist_id FROM checklist_items WHERE id = $1", [itemId]) : null;
  if (!r?.rows[0]) throw notFound("Item");
  await requireEdit(db, userId, r.rows[0].checklist_id);
  await db.query("DELETE FROM checklist_items WHERE id = $1", [itemId]);
}

export async function removeChecklist(db: Db, userId: string, id: string): Promise<string> {
  await requireEdit(db, userId, id);
  const r = await db.query<{ title: string }>("DELETE FROM checklists WHERE id = $1 RETURNING title", [id]);
  return r.rows[0]?.title ?? "";
}

export const KIND_LABEL: Record<ItemKind, string> = {
  document: "Document",
  signature: "Signature",
  consent: "Consent",
  filing: "Filing",
  payment: "Payment",
  condition: "Condition",
};

/** The checklist as CSV rows. */
export function checklistRows(c: Checklist): string[][] {
  return [
    ["#", "Item", "Type", "Responsible", "Section", "Status", "Notes", "Agreement text"],
    ...c.items.map((i, k) => [String(k + 1), i.item, KIND_LABEL[i.kind], i.party, i.section, i.status, i.notes, i.quote]),
  ];
}
