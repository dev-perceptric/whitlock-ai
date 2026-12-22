import "server-only";
import { visibleVaultSql } from "./access";
import { audit } from "./audit";
import { changedFiles, CITE_RE, demandChecks, renumber, type DemandCheck, type DemandSection, type DemandSource, type Tone } from "./demand-check";
import { BILLS_MARK, SECTIONS, writeSection, type SectionKey, type WriterFact } from "./demand-writer";
import { isUuid, withOrg, type Db } from "./db";
import { BAD_REQUEST, HttpError, notFound, str } from "./errors";
import { listFacts, showDate, type Fact } from "./facts";
import { requireInjuryCase, type InjuryCase } from "./injury";
import { specialsByProvider, specialsTotal } from "./injury-math";
import { orgKey } from "./fact-text";
import { getMatter, type MatterRow } from "./matters";
import { moneyField } from "./money-field";
import { inScope } from "./usage";

// Demand letters for injury matters. One letter per matter, in five sections. The AI writes the
// words; the table of bills and its total are worked out here, so the sums are always right.

const CONFLICT = 409;
const BODY_MAX = 50_000;
const INSTRUCTION_MAX = 1_000;
const MAX_FACTS = 400;

const SECTION_COLUMNS = "s.id, s.key, s.title, s.position, s.body, s.sources, s.status, s.revision, s.previous IS NOT NULL AS \"canUndo\"";

const conflict = () => new HttpError(CONFLICT, "Someone else changed this section. Copy your text, then reload to see theirs.");
const letterDollars = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });

// ---------------------------------------------------------------------------
// Opening the letter
// ---------------------------------------------------------------------------

export type Demand = {
  amount: string | null;
  sections: DemandSection[];
  canEdit: boolean;
  /** The current version of each cited file this person can still open. */
  versions: Record<string, number>;
};

async function canEditCase(db: Db, userId: string, matterId: string): Promise<boolean> {
  try {
    await requireInjuryCase(db, userId, matterId, "edit");
    return true;
  } catch (err) {
    if (err instanceof HttpError) return false;
    throw err;
  }
}

async function startDemand(db: Db, orgId: string, userId: string, matterId: string): Promise<void> {
  const r = await db.query<{ id: string }>("INSERT INTO demands (org_id, matter_id, created_by) VALUES ($1, $2, $3) ON CONFLICT (matter_id) DO NOTHING RETURNING id", [orgId, matterId, userId]);
  if (!r.rows[0]) return;
  await db.query(
    `INSERT INTO demand_sections (org_id, demand_id, key, title, position)
     SELECT $1, $2, s.key, s.title, s.n - 1 FROM unnest($3::text[], $4::text[]) WITH ORDINALITY AS s(key, title, n)`,
    [orgId, r.rows[0].id, SECTIONS.map((s) => s.key), SECTIONS.map((s) => s.title)],
  );
}

async function currentVersions(db: Db, userId: string, sections: DemandSection[]): Promise<Record<string, number>> {
  const ids = [...new Set(sections.flatMap((s) => s.sources.map((x) => x.documentId)))];
  const r = await db.query<{ id: string; version: number }>(
    `SELECT d.id, d.version FROM documents d JOIN vaults v ON v.id = d.vault_id WHERE d.id = ANY($1::uuid[]) AND ${visibleVaultSql("v", "$2")}`,
    [ids, userId],
  );
  return Object.fromEntries(r.rows.map((d) => [d.id, d.version]));
}

async function readDemand(db: Db, matterId: string): Promise<{ amount: string | null; sections: DemandSection[] }> {
  const d = await db.query<{ amount: string | null }>("SELECT amount FROM demands WHERE matter_id = $1", [matterId]);
  const s = await db.query<DemandSection>(`SELECT ${SECTION_COLUMNS} FROM demand_sections s JOIN demands d ON d.id = s.demand_id WHERE d.matter_id = $1 ORDER BY s.position`, [matterId]);
  return { amount: d.rows[0]?.amount ?? null, sections: s.rows };
}

/** The matter's letter. The first person who can edit the case starts it, with empty sections. */
export async function openDemand(db: Db, orgId: string, userId: string, matterId: string): Promise<Demand> {
  await requireInjuryCase(db, userId, matterId, "see");
  const canEdit = await canEditCase(db, userId, matterId);
  if (canEdit) await startDemand(db, orgId, userId, matterId);
  const letter = await readDemand(db, matterId);
  return { ...letter, canEdit, versions: await currentVersions(db, userId, letter.sections) };
}

/** How far along the letter is, for the case card. Null when nobody has started one. */
export async function demandProgress(db: Db, matterId: string): Promise<{ approved: number; total: number } | null> {
  const { sections } = await readDemand(db, matterId);
  return sections.length ? { approved: sections.filter((s) => s.status === "approved").length, total: sections.length } : null;
}

/** The check before the letter goes out. */
export function checksFor(demand: Demand, injury: InjuryCase, facts: Fact[]): DemandCheck[] {
  return demandChecks(demand.sections, {
    amount: demand.amount === null ? null : Number(demand.amount),
    policyLimit: injury.policy_limit === null ? null : Number(injury.policy_limit),
    specialsTotal: specialsTotal(facts),
    unchecked: facts.filter((f) => f.needs_review).length,
    changedFiles: changedFiles(demand.sections, demand.versions),
  });
}

/** Set the amount the letter asks for, or clear it. */
export async function setDemandAmount(db: Db, orgId: string, userId: string, matterId: string, value: unknown): Promise<string | null> {
  await requireInjuryCase(db, userId, matterId, "edit");
  const amount = moneyField(value, "Amount");
  await startDemand(db, orgId, userId, matterId);
  await db.query("UPDATE demands SET amount = $2 WHERE matter_id = $1", [matterId, amount]);
  await audit(db, orgId, userId, "demand.amount_set", (await getMatter(db, matterId))?.name, { matterId, amount });
  return amount;
}

// ---------------------------------------------------------------------------
// Changing a section
// ---------------------------------------------------------------------------

type SectionRow = DemandSection & { matter_id: string; amount: string | null; previous: { body: string; sources: DemandSource[]; status: DemandSection["status"] } | null };

/** A section and its matter, or a 404 when it is out of reach. */
export async function requireSection(db: Db, userId: string, sectionId: string, need: "see" | "edit"): Promise<SectionRow> {
  const r = isUuid(sectionId)
    ? await db.query<SectionRow>(`SELECT ${SECTION_COLUMNS}, s.previous, d.matter_id, d.amount FROM demand_sections s JOIN demands d ON d.id = s.demand_id WHERE s.id = $1`, [sectionId])
    : null;
  const s = r?.rows[0];
  if (!s) throw notFound("Section");
  await requireInjuryCase(db, userId, s.matter_id, need);
  return s;
}

type Change = { body: string; sources: DemandSource[]; status: DemandSection["status"]; previous: SectionRow["previous"] };

/** Save a change made to one revision of a section. Refused when someone else changed it first. */
async function writeChange(db: Db, sectionId: string, revision: number, c: Change): Promise<DemandSection> {
  const r = await db.query<DemandSection>(
    `UPDATE demand_sections s SET body = $3, sources = $4, status = $5, previous = $6, revision = revision + 1, updated_at = now()
      WHERE s.id = $1 AND s.revision = $2 RETURNING ${SECTION_COLUMNS}`,
    [sectionId, revision, c.body, JSON.stringify(c.sources), c.status, c.previous && JSON.stringify(c.previous)],
  );
  if (!r.rows[0]) throw conflict();
  return r.rows[0];
}

const before = (s: SectionRow) => ({ body: s.body, sources: s.sources, status: s.status });

/** Save a person's edit, or approve a section. Editing an approved section returns it to draft. */
export async function saveSection(db: Db, orgId: string, userId: string, sectionId: string, input: { body?: string; status?: "draft" | "approved"; revision: number }): Promise<DemandSection> {
  const s = await requireSection(db, userId, sectionId, "edit");
  if (s.revision !== input.revision) throw conflict();
  const typed = input.body === undefined ? s.body : str(input.body, "Section", BODY_MAX, false);
  const { text, sources } = input.body === undefined ? { text: s.body, sources: s.sources } : renumber(typed, s.sources);
  const changed = text !== s.body;
  if (input.status === "approved" && !text) throw new HttpError(BAD_REQUEST, "Write this section before you approve it.");
  const kept = changed || s.status === "empty" ? "draft" : s.status;
  const status = text ? (input.status ?? kept) : "empty";
  const saved = await writeChange(db, sectionId, input.revision, { body: text, sources, status, previous: changed ? before(s) : s.previous });
  const action = input.status === "approved" ? "demand.approved" : "demand.edited";
  await audit(db, orgId, userId, action, (await getMatter(db, s.matter_id))?.name, { matterId: s.matter_id, section: s.key });
  return saved;
}

/** Bring back the text from before the last change, with its approval. */
export async function undoSection(db: Db, orgId: string, userId: string, sectionId: string, revision: number): Promise<DemandSection> {
  const s = await requireSection(db, userId, sectionId, "edit");
  if (s.revision !== revision) throw conflict();
  if (!s.previous) throw new HttpError(BAD_REQUEST, "There's nothing to undo.");
  const saved = await writeChange(db, sectionId, revision, { ...s.previous, previous: null });
  await audit(db, orgId, userId, "demand.undone", (await getMatter(db, s.matter_id))?.name, { matterId: s.matter_id, section: s.key });
  return saved;
}

// ---------------------------------------------------------------------------
// Drafting a section
// ---------------------------------------------------------------------------

const FIRST_KINDS: Partial<Record<SectionKey, Fact["kind"][]>> = { specials: ["bill"], treatment: ["visit", "injury"] };

/** The facts one section's draft can see, in date order. When there are too many, the kinds it needs most come first. */
export function pickFacts(facts: Fact[], key: SectionKey): { shown: Fact[]; leftOut: number } {
  const usable = facts.filter((f) => f.counted);
  const first = FIRST_KINDS[key] ?? [];
  const ranked = [...usable.filter((f) => first.includes(f.kind)), ...usable.filter((f) => !first.includes(f.kind))];
  const chosen = new Set(ranked.slice(0, MAX_FACTS));
  return { shown: usable.filter((f) => chosen.has(f)), leftOut: usable.length - chosen.size };
}

/** The bills as a Markdown table, one row per provider, each citing its bills. */
function billsTable(facts: Fact[], numberOf: (f: Fact) => number | null): string {
  const bills = facts.filter((f) => f.kind === "bill" && f.counted && f.amount !== null);
  if (!bills.length) return "No bills have been found in the records yet. [CONFIRM: medical bills]";
  const day = (iso: string | null) => showDate({ happened_on: iso, date_text: "" });
  const cell = (s: string) => s.replaceAll("|", "/");
  const rows = specialsByProvider(facts).map((p) => {
    const mine = bills.filter((b) => orgKey(b.provider) === orgKey(p.provider) || (!b.provider && p.provider === specialsByProvider([b])[0].provider));
    const cites = mine.flatMap((b) => numberOf(b) ?? []).map((n) => `[${n}]`);
    return `| ${cell(p.provider)} | ${p.first === p.last ? day(p.first) : `${day(p.first)} to ${day(p.last)}`} | ${[letterDollars(p.total), cites.join("")].filter(Boolean).join(" ")} |`;
  });
  return ["| Provider | Dates | Amount billed |", "| --- | --- | --- |", ...rows, `| **Total** |  | **${letterDollars(specialsTotal(facts))}** |`].join("\n");
}

const isTableLine = (line: string) => line.trim().startsWith("|");

/** The current text as the AI should see it: citations by fact number, and our table as its mark. */
function currentFor(s: SectionRow, numberOfSource: (x: DemandSource) => number | null): string {
  const cited = s.body.replace(CITE_RE, (_, n: string) => {
    const at = s.sources[Number(n) - 1];
    const fact = at ? numberOfSource(at) : null;
    return fact === null ? "" : `[${fact}]`;
  });
  if (s.key !== "specials") return cited;
  const lines = cited.split("\n");
  const start = lines.findIndex(isTableLine);
  return start < 0 ? cited : [...lines.slice(0, start), BILLS_MARK, ...lines.slice(start).filter((l) => !isTableLine(l))].join("\n");
}

async function sourcesFor(db: Db, facts: Fact[]): Promise<Map<string, DemandSource>> {
  const docs = [...new Set(facts.flatMap((f) => f.document_id ?? []))];
  const r = await db.query<{ id: string; version: number }>(
    // The version the facts were read from, which may be older than the file is now.
    "SELECT d.id, COALESCE(f.version, d.version) AS version FROM documents d LEFT JOIN fact_files f ON f.document_id = d.id WHERE d.id = ANY($1::uuid[])",
    [docs],
  );
  const versions = new Map(r.rows.map((d) => [d.id, d.version]));
  return new Map(
    facts.flatMap((f): [string, DemandSource][] => (f.document_id ? [[f.id, { documentId: f.document_id, filename: f.filename ?? "", version: versions.get(f.document_id) ?? 1, page: f.page, quote: f.quote }]] : [])),
  );
}

type DraftContext = { section: SectionRow; matter: MatterRow; injury: InjuryCase; facts: Fact[]; sources: Map<string, DemandSource> };

async function draftContext(db: Db, userId: string, sectionId: string, revision: number): Promise<DraftContext> {
  const section = await requireSection(db, userId, sectionId, "edit");
  if (section.revision !== revision) throw conflict();
  const injury = await requireInjuryCase(db, userId, section.matter_id, "edit");
  const facts = injury.vault_id ? await listFacts(db, injury.vault_id) : [];
  return { section, matter: (await getMatter(db, section.matter_id)) as MatterRow, injury, facts, sources: await sourcesFor(db, facts) };
}

const sameSource = (a: DemandSource, b: DemandSource) => a.documentId === b.documentId && a.page === b.page && a.quote === b.quote;

/** Draft or redraft one section from the case's facts. The text it replaces can be brought back with Undo. */
export async function draftDemandSection(orgId: string, userId: string, sectionId: string, input: { tone: Tone; instruction: string; revision: number }): Promise<DemandSection> {
  const instruction = str(input.instruction, "Instruction", INSTRUCTION_MAX, false);
  const ctx = await withOrg(orgId, (db) => draftContext(db, userId, sectionId, input.revision));
  const { section, matter, injury, facts } = ctx;
  const key = section.key as SectionKey;
  const { shown, leftOut } = pickFacts(facts, key);
  // Numbers for the facts the draft can cite come first; the table of bills may cite the rest.
  const seen = new Set(shown);
  const numbered = [...shown, ...facts.filter((f) => !seen.has(f))].filter((f) => ctx.sources.has(f.id));
  const numbers = new Map(numbered.map((f, i) => [f.id, i + 1]));
  const all = numbered.map((f) => ctx.sources.get(f.id) as DemandSource);
  const numberOf = (f: Fact) => numbers.get(f.id) ?? null;
  const citable = shown.filter((f) => ctx.sources.has(f.id)).length;
  const dollars = (v: string | null) => (v === null ? "" : letterDollars(Number(v)));
  const rewriting = section.body && (instruction || input.tone !== "standard");
  const written = await inScope({ matterId: matter.id }, () =>
    writeSection({
      key,
      case: {
        matter: matter.name,
        client: matter.client,
        incident: injury.incident,
        incidentDate: injury.incident_date ? showDate({ happened_on: injury.incident_date, date_text: "" }) : "",
        state: injury.state,
        insurer: injury.insurer,
        claimNumber: injury.claim_number,
        policyLimit: dollars(injury.policy_limit),
        amount: dollars(section.amount),
        specialsTotal: letterDollars(specialsTotal(facts)),
      },
      facts: shown.map((f): WriterFact => ({ n: numberOf(f), date: showDate(f), kind: f.kind, provider: f.provider, description: f.description, amount: dollars(f.amount) })),
      hasBills: specialsTotal(facts) > 0,
      tone: input.tone,
      instruction,
      current: rewriting
        ? currentFor(section, (x) => {
            const at = all.findIndex((a) => sameSource(a, x));
            return at < 0 || at >= citable ? null : at + 1;
          })
        : "",
    }),
  );
  const honest = written.replace(CITE_RE, (mark, n: string) => (Number(n) >= 1 && Number(n) <= citable ? mark : ""));
  const table = key === "specials" ? billsTable(facts, numberOf) : "";
  const whole = honest.includes(BILLS_MARK) || !table ? honest.replaceAll(BILLS_MARK, () => table) : `${honest}\n\n${table}`;
  const note = leftOut ? `\n\n[CONFIRM: this case has more facts than one draft can use, so ${leftOut} were left out. Please check the chronology for anything missing, then delete this note.]` : "";
  const { text, sources } = renumber(`${whole.trim()}${note}`, all);
  return withOrg(orgId, async (db) => {
    // Access can change while the AI writes, so check it again before saving.
    await requireSection(db, userId, sectionId, "edit");
    const saved = await writeChange(db, sectionId, input.revision, { body: text, sources, status: "draft", previous: section.body ? before(section) : null });
    await db.query("UPDATE injury_cases SET stage = 'drafting' WHERE matter_id = $1 AND stage IN ('intake', 'records')", [matter.id]);
    await audit(db, orgId, userId, "demand.drafted", matter.name, { matterId: matter.id, section: key, tone: input.tone });
    return saved;
  });
}
