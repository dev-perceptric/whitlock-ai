import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { APIError } from "@anthropic-ai/sdk";
import { z } from "zod";
import { withOrg } from "./db";
import {
  aiMode,
  AiError,
  asData,
  earlierNote,
  CHAT_SYSTEM,
  checkStop,
  claude,
  demoChat,
  DRAFT_NOTE,
  escapeAttr,
  FALLBACK_BETA,
  friendly,
  MODEL,
  textOf,
  effortFor,
  type ChatMode,
  type ChatTurn,
  type Source,
  type Speed,
  trackCutOff,
  placeTag,
} from "./ai";
import { withSections } from "./source-sections";
import { guardUsage, trackUsage } from "./usage";
import { inReachSql, queryVector, searchChunks } from "./vaults";
import { readFiling, searchFilings, urlForFilingId } from "./edgar";
import { findCases, readCase } from "./case-law";
import { readEuLaw, searchEuLaw } from "./eulaw";
import { readSection, searchStatutes } from "./govinfo";
import type { OutsideSources } from "./sources";
import { demoFirmLine, withFirm } from "./firm-profile";
import { listClauses } from "./clauses";
import { addEditCard, checkQuotes, type Card, type ChatFile } from "./chat-answer";
import { checkPlaybook, suggestEdits } from "./chat-work";
import { asksForWork } from "./chat-work-words";
import { HttpError } from "./errors";
import { planRedline } from "./redline";
import { fold, WHY_TEXT } from "./textmatch";
import { searchApp, type SearchApp } from "./nango-search";

// ---------------------------------------------------------------------------
// The agent: Claude plans its own steps. It can search and read the chat's
// Vault, read review tables, search the web, and read SEC filings. Every page
// or passage a tool returns gets a source number the answer can cite.
// ---------------------------------------------------------------------------

/** One thing the agent did, shown in the thread as a step. */
export type AgentStep = {
  kind: StepKind;
  text: string;
  detail?: string;
};

export type StepKind = "search" | "list" | "read" | "table" | "web" | "filing" | "case" | "eulaw" | "statute" | "app" | "clause" | "plan" | "playbook" | "edits";

export type AgentEvent =
  | { type: "step"; step: AgentStep }
  | { type: "delta"; text: string }
  | { type: "retract" };

export type AgentOptions = {
  orgId: string;
  vault: { id: string; name: string } | null;
  /** Files attached to the thread. The tools can read these as well as the Vault. */
  files?: ChatFile[];
  sources: OutsideSources;
  /** Lets the agent check files against playbooks and suggest edits, as this person. */
  worker?: { userId: string; playbooks: { id: string; name: string; contract_type: string }[] };
  /** Apps the person connected that the agent may search (Notion, Confluence, Slack). */
  apps?: SearchApp[];
  /** The firm has saved clauses the agent may search. */
  clauses?: boolean;
  speed?: Speed;
  /** Sources found earlier in the same task, so their numbers stay the same. */
  startSources?: Source[];
  /** Replaces the usual system prompt rules, for one step of a plan. */
  extraSystem?: string;
  history: ChatTurn[];
  question: string;
  /** The words the person typed, without the files and selected text added to `question`. */
  request?: string;
  /** Wording the answer may quote without a source (see saidSoFar). */
  said: string;
  mode: ChatMode;
  emit: (e: AgentEvent) => void;
  /** Ends the work early. The answer is then whatever was written so far. */
  signal?: AbortSignal;
  /** Let the AI ask the person one question with choices, in place of an answer. */
  canAsk?: boolean;
};

export type AgentResult = {
  answer: string;
  sources: Source[];
  steps: AgentStep[];
  /** Quoted wording that is in none of the sources. */
  badQuotes?: string[];
  /** Playbook checks and suggested edits made along the way. */
  cards?: Card[];
  /** Set when the answer is a question for the person. */
  choices?: string[];
};

const MAX_TOOL_CALLS = 15;
const MAX_TURNS = 24;
const MAX_STREAM_RETRIES = 2;
const MAX_TOKENS = 16000;
const SEARCH_HITS = 8;
const READ_CHARS = 60_000;
const READ_DEFAULT_PAGES = 10;
const STORED_SOURCE_CHARS = 600;
const TABLE_CELL_CHARS = 300;
const MAX_TABLE_CELLS = 400;
const FILING_CHARS = 80_000;
const FILING_PAGE_CHARS = 4000;
const WEB_MAX_USES = 5;
const OPINION_CHARS = 80_000;
/** EU law text the AI reads in one go, and the size of each numbered piece of it. */
const LAW_CHARS = 80_000;
const LAW_PART_CHARS = 6000;
const STEP_QUERY_CHARS = 80;

// ---------------------------------------------------------------------------
// Tools
// ---------------------------------------------------------------------------

const SearchVaultInput = z.object({
  query: z.string().min(1).describe("Words to search for, like 'termination for convenience notice period'."),
  file_id: z.string().optional().describe("Only search this file (an id from list_files)."),
  folder: z.string().optional().describe("Only search files in the folder with this name."),
  file_type: z.string().optional().describe("Only search this kind of file: an extension like pdf, docx or eml, or a type from list_files like Email or NDA."),
  uploaded_after: z.string().optional().describe("Only files added on or after this date (YYYY-MM-DD)."),
  uploaded_before: z.string().optional().describe("Only files added on or before this date (YYYY-MM-DD)."),
});
const ListFilesInput = z.object({
  folder: z.string().optional().describe("Only list files in the folder with this name."),
});
const ReadFileInput = z.object({
  file_id: z.string().describe("The file's id from list_files or a search result."),
  start_page: z.number().int().min(1).optional().describe("First page to read. Default 1."),
  end_page: z.number().int().min(1).optional().describe("Last page to read. Default: about 10 pages after start_page."),
});
const ReadTableInput = z.object({
  table_id: z.string().describe("The review table's id from list_files."),
});
const SearchFilingsInput = z.object({
  query: z.string().min(1).describe("Exact words or a quoted phrase to find in filings, like '\"change of control\" severance'."),
  forms: z.string().optional().describe("Comma list of form types, like '10-K,8-K,DEF 14A'."),
  company: z.string().optional().describe("Company name to limit the search to."),
  from: z.string().optional().describe("Earliest filing date, YYYY-MM-DD."),
  to: z.string().optional().describe("Latest filing date, YYYY-MM-DD."),
});
const ReadFilingInput = z.object({
  filing_id: z.string().describe("The id from a search_filings result."),
});

const SearchCasesInput = z.object({
  query: z.string().min(1).describe("Words or a quoted phrase to find in US court opinions, like '\"implied covenant of good faith\" termination'."),
  court: z.string().optional().describe("CourtListener court ids separated by spaces, like 'scotus ca2 nyappdiv del'."),
  after: z.string().optional().describe("Earliest decision date, YYYY-MM-DD."),
  before: z.string().optional().describe("Latest decision date, YYYY-MM-DD."),
  newest: z.boolean().optional().describe("True when recent decisions or courts outside the library matter, like a question about state law. Uses a limited daily allowance, so leave it out otherwise."),
});
const ReadOpinionInput = z.object({
  opinion_id: z.string().describe("The opinion_id from a search_case_law result."),
});
const SearchEuInput = z.object({
  query: z.string().min(1).describe("A few words from the title of the EU law or ruling, like 'protection of natural persons personal data'. Titles are searched, not full text."),
});
const ReadEuInput = z.object({
  celex: z.string().describe("The CELEX number from search_eu_law, like '32016R0679'."),
  articles: z.array(z.string()).optional().describe("Article numbers to read, like ['6', '28']. Leave out to read the first articles."),
});
const SearchStatutesInput = z.object({
  query: z.string().min(1).describe("Words or a quoted phrase to find, like '\"beneficial owner\" definition'."),
  code: z.enum(["USCODE", "CFR"]).describe("USCODE for the United States Code (statutes), CFR for the Code of Federal Regulations."),
});
const ReadSectionInput = z.object({
  section_id: z.string().describe("The section_id from a search_statutes result."),
});

type ToolCtx = {
  orgId: string;
  vaultId: string | null;
  /** Ids of attached files, which may live in another Vault. */
  docs: string[];
  userId: string;
  cards: Card[];
  addSource: (s: Omit<Source, "n">) => number;
};
type ToolOutput = { content: string; step: AgentStep };
type ToolDef = {
  name: string;
  description: string;
  schema: z.ZodType;
  run: (input: never, ctx: ToolCtx) => Promise<ToolOutput>;
};

function defineTool<TSchema extends z.ZodType>(def: {
  name: string;
  description: string;
  schema: TSchema;
  run: (input: z.infer<TSchema>, ctx: ToolCtx) => Promise<ToolOutput>;
}): ToolDef {
  return def as ToolDef;
}

function short(s: string): string {
  return s.length > STEP_QUERY_CHARS ? `${s.slice(0, STEP_QUERY_CHARS)}...` : s;
}

function sourceTag(n: number, s: Omit<Source, "n">, body: string): string {
  const where = s.url ? `url="${escapeAttr(s.url)}"` : placeTag(s);
  return `<source n="${n}" document="${escapeAttr(s.filename)}" ${where}>\n${asData(body)}\n</source>`;
}

const searchVault = defineTool({
  name: "search_vault",
  description:
    "Search the text of every file in the Vault. Returns the best matching passages, each with a source number to cite. " +
    "Use several short searches with different words rather than one long one.",
  schema: SearchVaultInput,
  run: async (input, ctx) => {
    const vector = await queryVector(input.query);
    const hits = await withOrg(ctx.orgId, (db) => searchChunks(db, ctx.vaultId, input.query, SEARCH_HITS, {
        documentId: input.file_id && isId(input.file_id) ? input.file_id : undefined,
        folder: input.folder,
        fileType: input.file_type,
        after: input.uploaded_after,
        before: input.uploaded_before,
        docs: ctx.docs,
        vector,
      }),);
    const parts = hits.map((h) => {
      const s = { documentId: h.document_id, vaultId: h.vault_id, filename: h.filename, page: h.page_no, text: h.text, kind: "vault" as const };
      return sourceTag(ctx.addSource(s), s, h.text) + `\n(file_id: ${h.document_id})`;
    });
    const files = new Set(hits.map((h) => h.filename)).size;
    return {
      content: parts.length ? parts.join("\n\n") : "No passages matched. Try other words, or list_files and read_file.",
      step: { kind: "search", text: `Searched for "${short(input.query)}"`, detail: hits.length ? `${hits.length} passages in ${files} ${files === 1 ? "file" : "files"}` : "No matches" },
    };
  },
});

const listFiles = defineTool({
  name: "list_files",
  description: "List the files in the Vault (id, name, folder, type, pages) and the Vault's review tables.",
  schema: ListFilesInput,
  run: async (input, ctx) => {
    const data = await withOrg(ctx.orgId, async (db) => {
      const docs = await db.query<{ id: string; filename: string; folder: string | null; doc_type: string; page_count: number; status: string }>(
        `SELECT d.id, d.filename, f.name AS folder, d.doc_type, d.page_count, d.status
           FROM documents d LEFT JOIN folders f ON f.id = d.folder_id
          WHERE ${inReachSql("d.vault_id", "d.id")} ORDER BY f.name NULLS FIRST, d.filename`,
        [ctx.vaultId, ctx.docs],
      );
      const tables = await db.query<{ id: string; name: string; columns: string }>(
        `SELECT t.id, t.name, (SELECT count(*) FROM review_columns c WHERE c.table_id = t.id) AS columns
           FROM review_tables t WHERE t.vault_id = $1 ORDER BY t.created_at`,
        [ctx.vaultId],
      );
      return { docs: docs.rows, tables: tables.rows };
    });
    const wanted = input.folder?.trim().toLowerCase();
    const docs = wanted ? data.docs.filter((d) => (d.folder ?? "").toLowerCase() === wanted) : data.docs;
    const lines = docs.map((d) => `- ${d.filename} | id: ${d.id} | folder: ${d.folder ?? "(top)"} | type: ${d.doc_type || "Other"} | pages: ${d.page_count}${d.status === "ready" ? "" : ` | ${d.status}`}`);
    const tableLines = data.tables.map((t) => `- ${t.name} | table_id: ${t.id} | ${t.columns} columns`);
    return {
      content: `Files (${docs.length}):\n${lines.join("\n") || "(none)"}\n\nReview tables (${data.tables.length}):\n${tableLines.join("\n") || "(none)"}`,
      step: { kind: "list", text: wanted ? `Listed files in ${input.folder}` : ctx.vaultId ? "Listed the Vault's files" : "Listed the attached files", detail: `${docs.length} files` },
    };
  },
});

const readFile = defineTool({
  name: "read_file",
  description:
    "Read pages of one file in full. Each page comes back as its own source number. " +
    "Long files come back in parts; call again with a later start_page to keep reading.",
  schema: ReadFileInput,
  run: async (input, ctx) => {
    if (!isId(input.file_id)) throw new ToolInputError("file_id is not a valid id. Use an id from list_files.");
    const data = await withOrg(ctx.orgId, async (db) => {
      const doc = await db.query<{ filename: string; page_count: number; vault_id: string }>(
        `SELECT filename, page_count, vault_id FROM documents WHERE id = $1 AND ${inReachSql("vault_id", "id", "$2", "$3")} AND status = 'ready'`,
        [input.file_id, ctx.vaultId, ctx.docs],
      );
      if (!doc.rows.length) return null;
      const start = input.start_page ?? 1;
      const end = Math.min(input.end_page ?? start + READ_DEFAULT_PAGES - 1, doc.rows[0].page_count);
      const pages = await db.query<{ page_no: number; text: string }>(
        "SELECT page_no, text FROM document_pages WHERE document_id = $1 AND page_no BETWEEN $2 AND $3 ORDER BY page_no",
        [input.file_id, start, end],
      );
      return { doc: doc.rows[0], pages: pages.rows };
    });
    if (!data) throw new ToolInputError("No ready file with that id in this Vault.");
    const kept = takeWithin(data.pages, (p) => p.text.length, READ_CHARS);
    const parts = kept.map((p) => {
      const s = { documentId: input.file_id, vaultId: data.doc.vault_id, filename: data.doc.filename, page: p.page_no, text: p.text, kind: "vault" as const, whole: true };
      return sourceTag(ctx.addSource(s), s, p.text);
    });
    const first = kept[0]?.page_no;
    const last = kept.at(-1)?.page_no;
    const range = first === last ? `Page ${first}` : `Pages ${first}-${last} of ${data.doc.page_count}`;
    const more = last && last < data.doc.page_count ? `\n\n(Read pages ${first}-${last} of ${data.doc.page_count}. Call read_file with start_page ${last + 1} to keep reading.)` : "";
    return {
      content: parts.length ? parts.join("\n\n") + more : `No text on those pages. The file has ${data.doc.page_count} pages.`,
      step: { kind: "read", text: `Read ${data.doc.filename}`, detail: first ? range : "No text" },
    };
  },
});

const readTable = defineTool({
  name: "read_review_table",
  description: "Read a review table: one row per file, one column per question, with the extracted answers. Cells with a quote get a source number.",
  schema: ReadTableInput,
  run: async (input, ctx) => {
    if (!isId(input.table_id)) throw new ToolInputError("table_id is not a valid id. Use an id from list_files.");
    const data = await withOrg(ctx.orgId, async (db) => {
      const t = await db.query<{ name: string }>("SELECT name FROM review_tables WHERE id = $1 AND vault_id = $2", [input.table_id, ctx.vaultId]);
      if (!t.rows.length) return null;
      const cells = await db.query<{ label: string; filename: string; document_id: string; answer: string; quote: string; page_no: number | null; found: boolean }>(
        `SELECT col.label, d.filename, c.document_id, c.answer, c.quote, c.page_no, c.found
           FROM review_cells c
           JOIN review_columns col ON col.id = c.column_id
           JOIN documents d ON d.id = c.document_id
          WHERE col.table_id = $1 AND c.status = 'done'
          ORDER BY d.filename, col.position
          LIMIT ${MAX_TABLE_CELLS}`,
        [input.table_id],
      );
      return { name: t.rows[0].name, cells: cells.rows };
    });
    if (!data) throw new ToolInputError("No review table with that id in this Vault.");
    const lines = data.cells.map((c) => {
      const answer = c.found ? c.answer.slice(0, TABLE_CELL_CHARS) : "(not found)";
      if (!c.found || !c.quote || !c.page_no) return `- ${c.filename} | ${c.label}: ${answer}`;
      const n = ctx.addSource({ documentId: c.document_id, vaultId: ctx.vaultId ?? "", filename: c.filename, page: c.page_no, text: c.quote, kind: "vault" });
      return `- ${c.filename} | ${c.label}: ${answer} [source ${n}: "${c.quote.slice(0, TABLE_CELL_CHARS)}"]`;
    });
    return {
      content: lines.length ? `Review table "${data.name}":\n${lines.join("\n")}` : `Review table "${data.name}" has no filled cells yet.`,
      step: { kind: "table", text: `Read review table ${data.name}`, detail: `${data.cells.length} cells` },
    };
  },
});

const searchFilingsTool = defineTool({
  name: "search_filings",
  description: "Full-text search of SEC EDGAR filings (public company 10-Ks, 8-Ks, proxy statements, exhibits like material contracts). Returns filing ids to read, newest first.",
  schema: SearchFilingsInput,
  run: async (input) => {
    const hits = await searchFilings(input.query, { forms: input.forms, company: input.company, from: input.from, to: input.to });
    const lines = hits.map((h) => `- filing_id: ${h.id} | ${h.company} | ${h.form} ${h.fileType} | filed ${h.filed}${h.description ? ` | ${h.description}` : ""}`);
    return {
      content: lines.length ? `SEC filings:\n${lines.join("\n")}` : "No filings matched. Try fewer or different words.",
      step: { kind: "filing", text: `Searched SEC filings for "${short(input.query)}"`, detail: `${hits.length} filings` },
    };
  },
});

const readFilingTool = defineTool({
  name: "read_filing",
  description: "Read the text of one SEC filing document from search_filings. Long filings are cut off; each part is a source number.",
  schema: ReadFilingInput,
  run: async (input, ctx) => {
    const url = urlForFilingId(input.filing_id);
    if (!url) throw new ToolInputError("filing_id is not valid. Use an id from search_filings.");
    const text = (await readFiling(url)).slice(0, FILING_CHARS);
    const title = `SEC filing ${input.filing_id.split(":")[1]?.split("@")[0] ?? ""}`.trim();
    const chunks = splitText(text, FILING_PAGE_CHARS);
    const parts = chunks.map((chunk, i) => {
      const s = { documentId: "", vaultId: "", filename: title, page: i + 1, text: chunk, kind: "filing" as const, url };
      return sourceTag(ctx.addSource(s), s, chunk);
    });
    return {
      content: parts.length ? parts.join("\n\n") : "The filing had no readable text.",
      step: { kind: "filing", text: `Read ${title}`, detail: `${chunks.length} parts` },
    };
  },
});

const searchCaseLaw = defineTool({
  name: "search_case_law",
  description: "Search US court opinions. Returns cases with court, date, citation and an opinion_id to read, and says which courts were searched.",
  schema: SearchCasesInput,
  run: async (input) => {
    const { hits, note } = await findCases(input.query, { court: input.court, after: input.after, before: input.before, newest: input.newest });
    const lines = hits.map((h) => `- opinion_id: ${h.opinionId} | ${h.name}${h.citation ? `, ${h.citation}` : ""} | ${h.court} | decided ${h.date}\n  ${h.snippet}`);
    return {
      content: [lines.length ? `Cases:\n${lines.join("\n")}` : "No cases matched. Try fewer or different words.", note].filter(Boolean).join("\n\n"),
      step: { kind: "case", text: `Searched case law for "${short(input.query)}"`, detail: `${hits.length} cases` },
    };
  },
});

const readOpinionTool = defineTool({
  name: "read_opinion",
  description: "Read the text of one court opinion from search_case_law. Long opinions are cut off; each part is a source number.",
  schema: ReadOpinionInput,
  run: async (input, ctx) => {
    const o = await readCase(input.opinion_id.trim());
    const chunks = splitText(o.text.slice(0, OPINION_CHARS), FILING_PAGE_CHARS);
    const parts = chunks.map((chunk, i) => {
      const s = { documentId: "", vaultId: "", filename: o.name, page: i + 1, text: chunk, kind: "case" as const, url: o.url };
      return sourceTag(ctx.addSource(s), s, chunk);
    });
    return {
      content: parts.length ? parts.join("\n\n") : "The opinion had no readable text.",
      step: { kind: "case", text: `Read ${o.name}`, detail: `${chunks.length} parts` },
    };
  },
});

const searchEuLawTool = defineTool({
  name: "search_eu_law",
  description: "Search the titles of EU regulations, directives, decisions and EU court rulings (EUR-Lex). Returns CELEX numbers to read, newest first.",
  schema: SearchEuInput,
  run: async (input) => {
    const hits = await searchEuLaw(input.query);
    const lines = hits.map((h) => `- celex: ${h.celex} | ${h.date} | ${h.title}`);
    return {
      content: lines.length ? `EU law:\n${lines.join("\n")}` : "Nothing matched. Use fewer words from the law's title, like 'general data protection'.",
      step: { kind: "eulaw", text: `Searched EU law for "${short(input.query)}"`, detail: `${hits.length} results` },
    };
  },
});

export const readEuLawTool = defineTool({
  name: "read_eu_law",
  description: "Read articles of an EU law or ruling by CELEX number. Each article is its own source number.",
  schema: ReadEuInput,
  run: async (input, ctx) => {
    const law = await readEuLaw(input.celex.trim(), input.articles ?? []);
    // A long article or ruling becomes several numbered pieces, so none of it is lost.
    const pieces = law.parts.flatMap((p) => splitText(p.text, LAW_PART_CHARS).map((text) => ({ label: p.label, url: p.url, text })));
    const kept = takeWithin(pieces, (p) => p.text.length, LAW_CHARS);
    const parts = kept.map((p) => {
      const s = { documentId: "", vaultId: "", filename: `${law.celex} ${p.label}`, page: 0, text: p.text, kind: "eulaw" as const, url: p.url };
      return sourceTag(ctx.addSource(s), s, p.text);
    });
    const cut = kept.length < pieces.length;
    const notes = [
      cut && `The text is longer than can be read at once. It stops in ${kept.at(-1)?.label}, and the rest was NOT read. Say so in the answer. Ask for fewer articles to read more.`,
      law.missing.length > 0 && `This law has no article ${law.missing.join(", ")}. Say so in the answer.`,
      law.articles > law.parts.length && `This law has ${law.articles} articles. Ask for others with the articles field.`,
    ].filter(Boolean);
    const labels = Array.from(new Set(kept.map((p) => p.label))).join(", ");
    return {
      content: [...parts, ...notes.map((n) => `(${n})`)].join("\n\n"),
      step: { kind: "eulaw", text: cut ? `Read the first part of ${law.celex}` : `Read ${law.celex}`, detail: cut ? `${labels}. The rest was too long to read` : labels },
    };
  },
});

const searchStatutesTool = defineTool({
  name: "search_statutes",
  description: "Search the United States Code or the Code of Federal Regulations (govinfo). Returns sections with a section_id to read.",
  schema: SearchStatutesInput,
  run: async (input) => {
    const hits = await searchStatutes(input.query, input.code);
    const lines = hits.map((h) => `- section_id: ${h.sectionId} | ${h.citation} | ${h.title} | edition ${h.date}`);
    const name = input.code === "CFR" ? "the CFR" : "the US Code";
    return {
      content: lines.length ? `Sections:\n${lines.join("\n")}` : "No sections matched. Try fewer or different words.",
      step: { kind: "statute", text: `Searched ${name} for "${short(input.query)}"`, detail: `${hits.length} sections` },
    };
  },
});

const readSectionTool = defineTool({
  name: "read_section",
  description: "Read one section of the US Code or the CFR from search_statutes.",
  schema: ReadSectionInput,
  run: async (input, ctx) => {
    const sec = await readSection(input.section_id.trim());
    const chunks = splitText(sec.text.slice(0, FILING_CHARS), FILING_PAGE_CHARS);
    const parts = chunks.map((chunk, i) => {
      const s = { documentId: "", vaultId: "", filename: sec.citation, page: i + 1, text: chunk, kind: "statute" as const, url: sec.url };
      return sourceTag(ctx.addSource(s), s, chunk);
    });
    return {
      content: parts.length ? parts.join("\n\n") : "The section had no readable text.",
      step: { kind: "statute", text: `Read ${sec.citation}`, detail: `${chunks.length} parts` },
    };
  },
});

const SearchAppsInput = z.object({
  app: z.string().describe("Which connected app to search, by its key."),
  query: z.string().min(1).describe("Words to search for."),
});

/** One tool for the apps this person connected. Each hit is a source with a link. */
function appSearchTool(apps: SearchApp[]): ToolDef {
  return defineTool({
    name: "search_connected_apps",
    description: `Search the user's own connected apps: ${apps.map((a) => `${a.app} (${a.label})`).join(", ")}. Returns pages or messages with links.`,
    schema: SearchAppsInput,
    run: async (input, ctx) => {
      const app = apps.find((a) => a.app === input.app.trim().toLowerCase()) ?? apps.find((a) => a.label.toLowerCase() === input.app.trim().toLowerCase());
      if (!app) return { content: `Unknown app. Use one of: ${apps.map((a) => a.app).join(", ")}.`, step: { kind: "app", text: "Picked an app that is not connected" } };
      const hits = await searchApp(app, input.query);
      const parts = hits.map((h) => {
        const text = [h.title, h.when && `(${h.when.slice(0, "YYYY-MM-DD".length)})`, h.text].filter(Boolean).join(" ");
        const src = { documentId: "", vaultId: "", filename: `${app.label}: ${h.title}`, page: 1, text, kind: "app" as const, url: h.url };
        return sourceTag(ctx.addSource(src), src, text);
      });
      return {
        content: parts.length ? parts.join("\n\n") : `Nothing in ${app.label} matched. Try other words.`,
        step: { kind: "app", text: `Searched ${app.label} for "${short(input.query)}"`, detail: `${hits.length} results` },
      };
    },
  });
}

const SearchClausesInput = z.object({
  query: z.string().min(1).describe("Words for the kind of clause wanted, like 'limitation of liability' or 'non-solicit'."),
});
const CLAUSE_HITS = 5;

/** The firm's clause library. Each clause found is a source the answer can cite. */
const searchClauseLibrary = defineTool({
  name: "search_clause_library",
  description: "Search the firm's own clause library: clauses the firm saved with a name, a type and notes on when to use them. Prefer these over writing a clause from scratch.",
  schema: SearchClausesInput,
  run: async (input, ctx) => {
    const found = (await withOrg(ctx.orgId, (db) => listClauses(db, ctx.userId, input.query))).slice(0, CLAUSE_HITS);
    const parts = found.map((c) => {
      const text = [c.kind && `Type: ${c.kind}`, c.notes && `When to use: ${c.notes}`, c.body].filter(Boolean).join("\n");
      const src = { documentId: "", vaultId: "", filename: `Clause library: ${c.name}`, page: 1, text, kind: "clause" as const, url: `/library?tab=clauses#clause-${c.id}` };
      return sourceTag(ctx.addSource(src), src, text);
    });
    return {
      content: parts.length ? parts.join("\n\n") : "No saved clause matched. Try other words.",
      step: { kind: "clause", text: `Searched the clause library for "${short(input.query)}"`, detail: `${found.length} clauses` },
    };
  },
});

const FindExactInput = z.object({
  phrase: z.string().min(2).max(300).describe("The exact words to find, without quote marks."),
});

/** Curly quotes, long dashes and hard spaces, and the plain sign each one counts as. The doubled '' is one quote mark in SQL. */
const CURLY = "\u2018\u2019\u201C\u201D\u2013\u2014\u2011\u00A0";
const STRAIGHT = "''".repeat(2) + '""--- ';

export type ExactHits = { total: number; files: { id: string; filename: string; count: number; pages: number[] }[]; checked: number; unread: string[] };

/** Count exact wording in every file of a Vault, and in the `extra` files. Case, spacing and the style of quote marks and dashes are ignored. */
export async function findExact(orgId: string, vaultId: string | null, phrase: string, extra: string[] = []): Promise<ExactHits> {
  const same = (sql: string) => `lower(regexp_replace(translate(${sql}, '${CURLY}', '${STRAIGHT}'), '\\s+', ' ', 'g'))`;
  return withOrg(orgId, async (db) => {
    const hits = await db.query<{ id: string; filename: string; page_no: number; n: number }>(
      `WITH q AS (SELECT btrim(${same("$2::text")}) AS q),
            pages AS (SELECT d.id, d.filename, p.page_no, ${same("p.text")} AS t
                        FROM documents d JOIN document_pages p ON p.document_id = d.id
                       WHERE ${inReachSql("d.vault_id", "d.id", "$1", "$3")} AND d.status = 'ready')
       SELECT id, filename, page_no, ((length(t) - length(replace(t, q, ''))) / length(q))::int AS n
         FROM pages, q WHERE q <> '' AND position(q in t) > 0 ORDER BY filename, page_no`,
      [vaultId, phrase, extra],
    );
    const docs = await db.query<{ filename: string; readable: boolean }>(
      `SELECT d.filename, d.status = 'ready' AND EXISTS (SELECT 1 FROM document_pages p WHERE p.document_id = d.id AND btrim(p.text) <> '') AS readable
         FROM documents d WHERE ${inReachSql("d.vault_id", "d.id")} ORDER BY d.filename`,
      [vaultId, extra],
    );
    const byFile = new Map<string, ExactHits["files"][number]>();
    hits.rows.forEach((h) => {
      const f = byFile.get(h.id) ?? { id: h.id, filename: h.filename, count: 0, pages: [] };
      byFile.set(h.id, { ...f, count: f.count + h.n, pages: [...f.pages, h.page_no] });
    });
    return {
      total: hits.rows.reduce((n, h) => n + h.n, 0),
      files: [...byFile.values()],
      checked: docs.rows.filter((d) => d.readable).length,
      unread: docs.rows.filter((d) => !d.readable).map((d) => d.filename),
    };
  });
}

const findExactTool = defineTool({
  name: "find_exact_text",
  description:
    "Find exact wording in every file of the Vault and count it. Use it for questions such as which files contain a phrase, or how often a term appears. " +
    "It checks every file, so it can show that a phrase is absent. It does not see wording split across two pages. To cite a result, read that page.",
  schema: FindExactInput,
  run: async (input, ctx) => {
    const r = await findExact(ctx.orgId, ctx.vaultId, input.phrase, ctx.docs);
    const lines = r.files.map((f) => `- ${f.filename} | file_id: ${f.id} | ${f.count} times | pages: ${f.pages.join(", ")}`);
    const unread = r.unread.length ? `\n\nThese files could not be read, so tell the user they were not checked: ${r.unread.join("; ")}` : "";
    return {
      content: `Found ${r.total} times in ${r.files.length} of ${r.checked} files.\n${asData(lines.join("\n"))}${asData(unread)}`,
      step: { kind: "search", text: `Looked for the exact words "${short(input.phrase)}"`, detail: `${r.files.length} of ${r.checked} files${r.unread.length ? `, ${r.unread.length} could not be read` : ""}` },
    };
  },
});

const docIds = (files: ChatFile[] = []) => files.map((f) => f.id);

const ASK_USER = "ask_user";
const MIN_CHOICES = 2;
const MAX_CHOICES = 5;
const AskUserInput = z.object({
  question: z.string().min(1).describe("One short question."),
  choices: z.array(z.string().min(1)).min(MIN_CHOICES).max(MAX_CHOICES).describe("Two to five short answers the user can pick from. They can also type their own."),
});

/** Ends the turn: the question becomes the answer, with buttons under it. */
const askUserTool = defineTool({
  name: ASK_USER,
  description:
    "Ask the user one question, with a few choices, when the request can mean different things and a wrong guess would waste their time. " +
    "Look in the files first. Do not use it for small details; make a sensible choice and say what you assumed.",
  schema: AskUserInput,
  run: async (input) => ({ content: "", step: { kind: "plan", text: "Asked you a question", detail: short(input.question) } }),
});

const MAX_CHAT_EDITS = 40;
const CheckPlaybookInput = z.object({
  playbook_id: z.string().describe("The playbook's id from the list in your instructions."),
  file_id: z.string().describe("The file's id from list_files, a search result or the attached files."),
  notes: z.string().max(2000).optional().describe("What the user said about this deal that changes how firm to be."),
});
const SuggestEditsInput = z.object({
  file_id: z.string().describe("The file's id from list_files, a search result or the attached files."),
  edits: z
    .array(
      z.object({
        find: z.string().min(1).max(4000).describe("Exact text copied from ONE paragraph of the file, long enough to be unique."),
        replace: z.string().max(4000).describe("The new text for that span. Empty to delete it."),
        reason: z.string().max(500).describe("One short sentence a lawyer would put in a margin comment."),
      }),
    )
    .min(1)
    .max(MAX_CHAT_EDITS),
});

/** Files the tools may touch are the ones in the thread's reach, even if the person can open others. */
async function requireReach(ctx: ToolCtx, fileId: string): Promise<void> {
  const ok = isId(fileId) && (await withOrg(ctx.orgId, (db) => db.query(`SELECT 1 FROM documents WHERE id = $1 AND ${inReachSql("vault_id", "id", "$2", "$3")} AND status = 'ready'`, [fileId, ctx.vaultId, ctx.docs]))).rows.length;
  if (!ok) throw new ToolInputError("No ready file with that id here. Use an id from list_files.");
}

/** Number each quote as a source, on the page it appears on, so the answer can cite it. */
async function citeQuotes(ctx: ToolCtx, file: { documentId: string; vaultId: string; filename: string }, quotes: string[]): Promise<(number | null)[]> {
  const pages = await withOrg(ctx.orgId, async (db) => (await db.query<{ page_no: number; text: string }>("SELECT page_no, text FROM document_pages WHERE document_id = $1 ORDER BY page_no", [file.documentId])).rows.map((p) => ({ n: p.page_no, text: fold(p.text).text })));
  return quotes.map((q) => {
    const page = q.trim() ? pages.find((p) => p.text.includes(fold(q).text.trim())) : undefined;
    return page ? ctx.addSource({ ...file, page: page.n, text: q, kind: "vault" }) : null;
  });
}

const checkPlaybookTool = defineTool({
  name: "check_playbook",
  description: "Check one file against one of the firm's playbooks. Returns a result for every rule. The user also sees the full check as a card, with a suggested fix for each clause that needs one.",
  schema: CheckPlaybookInput,
  run: async (input, ctx) => {
    await requireReach(ctx, input.file_id);
    const { card, results, unread } = await checkPlaybook(ctx.orgId, ctx.userId, input.playbook_id, input.file_id, { notes: input.notes });
    ctx.cards.push(card);
    const marks = await citeQuotes(ctx, card, results.map((r) => r.quote));
    const lines = results.map((r, i) => `- ${r.clause}: ${r.status}. ${r.reason}${r.quote ? ` Quote${marks[i] ? ` [source ${marks[i]}]` : ""}: "${r.quote}"` : ""}${r.edit?.found ? " (a fix is suggested on the card)" : ""}`);
    const fine = results.filter((r) => r.status === "meets" || r.status === "fallback").length;
    return {
      content: `Checked. The user sees every rule on a card, so sum up what matters most.${unread ? ` Also tell them this: ${unread}` : ""}\n${asData(lines.join("\n"))}`,
      step: { kind: "playbook", text: `Checked ${card.filename} against ${card.kind === "playbook" ? card.playbook : ""}`, detail: `${fine} of ${results.length} rules are fine` },
    };
  },
});

const suggestEditsTool = defineTool({
  name: "suggest_edits",
  description: "Suggest changes to one file. The user sees each edit on a card and accepts or rejects it, then gets a Word file with tracked changes. This does not change the file. Read the file first so the wording is exact.",
  schema: SuggestEditsInput,
  run: async (input, ctx) => {
    await requireReach(ctx, input.file_id);
    const r = await suggestEdits(ctx.orgId, ctx.userId, input.file_id, input.edits);
    if (r.edits.length) addEditCard(ctx.cards, r.file, r.edits);
    const missed = r.missed.map((e) => `- "${e.find}" (${WHY_TEXT[e.why ?? "missing"]}.)`).join("\n");
    return {
      content: `${r.edits.length} edits are on the card.${missed ? ` These were left out. Copy the wording exactly from one paragraph, with enough of the words around it that it is in the file only once, and send only these again:\n${asData(missed)}` : ""}`,
      step: { kind: "edits", text: `Suggested edits to ${r.file.filename}`, detail: `${r.edits.length} ${r.edits.length === 1 ? "edit" : "edits"}` },
    };
  },
});

const FILE_TOOLS = [searchVault, findExactTool, listFiles, readFile];
const VAULT_TOOLS = [...FILE_TOOLS, readTable];
const EDGAR_TOOLS = [searchFilingsTool, readFilingTool];
const CASE_TOOLS = [searchCaseLaw, readOpinionTool];
const EU_TOOLS = [searchEuLawTool, readEuLawTool];
const STATUTE_TOOLS = [searchStatutesTool, readSectionTool];

class ToolInputError extends Error {}

// A database id. Matches "0d29f4bd-c9b4-433b-9782-9caa571e6200"; rejects "doc-12".
// Test: https://regex101.com/?flavor=javascript&flags=i&regex=%5E%5B0-9a-f%5D%7B8%7D-%5B0-9a-f%5D%7B4%7D-%5B0-9a-f%5D%7B4%7D-%5B0-9a-f%5D%7B4%7D-%5B0-9a-f%5D%7B12%7D%24&testString=0d29f4bd-c9b4-433b-9782-9caa571e6200
const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isId(s: string): boolean {
  return ID_RE.test(s);
}

/** Keep items from the start while their total size stays under the limit (always at least one). */
function takeWithin<TItem>(items: TItem[], size: (item: TItem) => number, limit: number): TItem[] {
  return items.reduce<{ kept: TItem[]; total: number; full: boolean }>(
    (acc, item) => {
      if (acc.full) return acc;
      const next = acc.total + size(item);
      if (acc.kept.length && next > limit) return { ...acc, full: true };
      return { kept: [...acc.kept, item], total: next, full: false };
    },
    { kept: [], total: 0, full: false },
  ).kept;
}

function splitText(text: string, size: number): string[] {
  return Array.from({ length: Math.ceil(text.length / size) }, (_, i) => text.slice(i * size, (i + 1) * size));
}

function toolParam(t: ToolDef): Anthropic.Beta.BetaTool {
  const { $schema: _drop, ...schema } = z.toJSONSchema(t.schema) as Record<string, unknown>;
  return {
    name: t.name,
    description: t.description,
    // z.toJSONSchema returns a JSON Schema object for a z.object, which is what the API expects.
    input_schema: schema as Anthropic.Beta.BetaTool.InputSchema,
    eager_input_streaming: true,
  };
}

// ---------------------------------------------------------------------------
// System prompt
// ---------------------------------------------------------------------------

const canWork = (opts: AgentOptions) => !!opts.worker && (!!opts.vault || !!opts.files?.length);
const workTools = (opts: AgentOptions) => (canWork(opts) ? [suggestEditsTool, ...(opts.worker?.playbooks.length ? [checkPlaybookTool] : [])] : []);

/** What the agent may do to files, and which playbooks the firm has. */
function workRules(opts: AgentOptions): string {
  if (!canWork(opts)) return "";
  const books = (opts.worker?.playbooks ?? []).map((p) => `- ${asData(p.name)}${p.contract_type ? ` (${asData(p.contract_type)})` : ""}: playbook_id ${p.id}`);
  return `

Working on files:
- When the user asks you to change, redline or mark up a file, read it, then use suggest_edits. The user decides on each edit, so never say that a file was changed. Keep each edit as small as it can be. Do not repeat the edits in your answer; say in a sentence or two what they do.
${books.length ? `- When the user asks to check a file against a playbook, use check_playbook with the one that fits. The firm's playbooks:\n${books.join("\n")}` : "- The firm has no playbooks yet. They can be made in the Library."}`;
}

function agentSystem(opts: AgentOptions): string {
  const have = [
    opts.vault ? `the Vault "${opts.vault.name}" (search_vault, find_exact_text, list_files, read_file, read_review_table)` : "",
    opts.files?.length ? `files the user attached: ${opts.files.map((f) => `"${escapeAttr(f.name)}" (file_id ${f.id})`).join(", ")} (search_vault, find_exact_text, list_files, read_file)` : "",
    opts.sources.web ? "the web (web_search)" : "",
    opts.sources.edgar ? "SEC EDGAR filings (search_filings, read_filing)" : "",
    opts.sources.caselaw ? "US case law (search_case_law, read_opinion)" : "",
    opts.sources.eulaw ? "EU law (search_eu_law, read_eu_law)" : "",
    opts.sources.statutes ? "the US Code and the CFR (search_statutes, read_section)" : "",
    opts.apps?.length ? `the user's connected apps: ${opts.apps.map((a) => a.label).join(", ")} (search_connected_apps)` : "",
    opts.clauses ? "the firm's clause library (search_clause_library)" : "",
  ].filter(Boolean);
  return `${CHAT_SYSTEM}

You can use tools to look things up in: ${have.join("; ")}.

How to work:
- Plan briefly, then use the tools. Search with a few different phrasings. Read the full pages when a passage looks relevant, since key terms are often defined elsewhere.
- For questions about every file or a comparison, list the files first, then check each one.
- Cite every fact from a tool result with its source number in square brackets, like [3]. Only use numbers that appear in tool results. Web results carry their own citations.
- When you cite a case, give its name, court and year. When you cite a statute or an EU law, give the section or article. Never cite a case, statute or article you did not read in a tool result.
- Put wording you copy from a source in quotation marks, exactly as the source writes it. Use quotation marks for nothing else.
- Never put client names, private facts or text from the user's files into a web, case law or other outside search. Search for the legal question in general terms.
- Stop using tools once you have what you need, then write the answer for the user.${workRules(opts)}${opts.extraSystem ? `\n\n${opts.extraSystem}` : ""}`;
}

// ---------------------------------------------------------------------------
// The loop
// ---------------------------------------------------------------------------

export async function runAgent(opts: AgentOptions): Promise<AgentResult> {
  const result = await answerWith(opts);
  return { ...result, sources: await withSections(opts.orgId, result.sources) };
}

async function answerWith(opts: AgentOptions): Promise<AgentResult> {
  const sources: Source[] = [...(opts.startSources ?? [])];
  const steps: AgentStep[] = [];
  const cards: Card[] = [];
  const addSource = (s: Omit<Source, "n">): number => {
    const found = sources.find((x) => x.documentId && x.documentId === s.documentId && x.page === s.page && x.text === s.text);
    if (found) return found.n;
    const n = sources.length + 1;
    sources.push({ ...s, n });
    return n;
  };
  const step = (st: AgentStep) => {
    steps.push(st);
    opts.emit({ type: "step", step: st });
  };

  if (aiMode() === "demo") return demoAgent(opts, addSource, step, sources, steps, cards);

  const on = opts.sources;
  const tools = [
    ...(opts.vault ? VAULT_TOOLS : opts.files?.length ? FILE_TOOLS : []),
    ...(on.edgar ? EDGAR_TOOLS : []),
    ...(on.caselaw ? CASE_TOOLS : []),
    ...(on.eulaw ? EU_TOOLS : []),
    ...(on.statutes ? STATUTE_TOOLS : []),
    ...(opts.apps?.length ? [appSearchTool(opts.apps)] : []),
    ...(opts.clauses ? [searchClauseLibrary] : []),
    ...workTools(opts),
    ...(opts.canAsk ? [askUserTool] : []),
  ];
  const env: TurnEnv = {
    opts,
    tools: [
      ...tools.map(toolParam),
      ...(on.web ? [{ type: "web_search_20260318" as const, name: "web_search" as const, max_uses: WEB_MAX_USES }] : []),
    ],
    byName: new Map(tools.map((t) => [t.name, t])),
    ctx: { orgId: opts.orgId, vaultId: opts.vault?.id ?? null, docs: docIds(opts.files), userId: opts.worker?.userId ?? "", cards, addSource },
    step,
  };
  const question = opts.mode === "draft" ? opts.question + DRAFT_NOTE : opts.question;
  const system = await withFirm(agentSystem(opts), { style: true });

  // The conversation so far, how many tools ran, and the answer blocks since the last tool round.
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    ...opts.history.map((t) => ({ role: t.role, content: t.content })),
    { role: "user", content: opts.history.length ? earlierNote(opts.startSources ?? []) + question : question },
  ];
  let asked: { question: string; choices: string[] } | null = null;
  let toolCalls = 0;
  let answerBlocks: Anthropic.Beta.BetaContentBlock[] = [];
  let shownText = "";

  async function turn(n: number): Promise<void> {
    opts.signal?.throwIfAborted();
    if (n >= MAX_TURNS) throw new AiError("The research took too many steps. Try a narrower question.");
    const msg = await streamTurn(toolCalls >= MAX_TOOL_CALLS, 0);
    checkStop(msg.stop_reason === "refusal" ? msg.stop_reason : null);
    const toolUses = msg.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
    if (msg.stop_reason === "max_tokens") {
      throw new AiError(toolUses.length ? "A tool request was cut off. Try a narrower question." : "The answer was too long and got cut off. Try a narrower request.");
    }
    // Pass the assistant content back unchanged (thinking blocks included).
    messages.push({ role: "assistant", content: msg.content });
    noteWebSearches(msg.content, step);
    answerBlocks = [...answerBlocks, ...msg.content];

    if (msg.stop_reason === "pause_turn") return turn(n + 1);
    if (msg.stop_reason !== "tool_use" || !toolUses.length) return;

    // Text written before a tool call is planning, so clear it from the screen.
    if (shownText) opts.emit({ type: "retract" });
    shownText = "";
    answerBlocks = [];
    const ask = toolUses.map((use) => (use.name === ASK_USER ? AskUserInput.safeParse(use.input).data : undefined)).find(Boolean);
    if (ask) {
      asked = ask;
      step({ kind: "plan", text: "Asked you a question" });
      return;
    }
    const results = await Promise.all(toolUses.map((use) => runTool(use, env)));
    toolCalls += toolUses.length;
    messages.push({ role: "user", content: results });
    return turn(n + 1);
  }

  async function streamTurn(outOfCalls: boolean, attempt: number): Promise<Anthropic.Beta.BetaMessage> {
    const before = shownText;
    const stream = claude().beta.messages.stream({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      system,
      tools: env.tools,
      tool_choice: outOfCalls ? { type: "none" } : { type: "auto" },
      output_config: { effort: effortFor(opts.speed) },
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      messages,
    }, { signal: opts.signal });
    stream.on("text", (delta) => {
      shownText += delta;
      opts.emit({ type: "delta", text: delta });
    });
    try {
      const final = await stream.finalMessage();
      await trackUsage(final.usage);
      return final;
    } catch (err) {
      await trackCutOff(stream);
      // A typed API error is final. Anything else (like a cut-off stream) is retried.
      if (err instanceof APIError || attempt >= MAX_STREAM_RETRIES) throw err;
      if (shownText !== before) opts.emit({ type: "retract" });
      shownText = before;
      return streamTurn(outOfCalls, attempt + 1);
    }
  }

  step({ kind: "plan", text: "Planning the research" });
  try {
    await guardUsage();
    await turn(0);
  } catch (err) {
    if (opts.signal?.aborted) return { ...finished(opts, shownText.trim(), sources, steps), cards };
    friendly(err);
  }
  // The question is set inside turn(), which TypeScript cannot see.
  const clarify = asked as { question: string; choices: string[] } | null;
  if (clarify) return { answer: clarify.question, choices: clarify.choices, sources: [], steps, cards };
  const answer = answerWithWebCites(answerBlocks, addSource).trim();
  if (!answer) throw new AiError("The AI returned an empty answer. Try again.");
  return { ...finished(opts, answer, sources, steps), cards };
}

/** Check the quotes while the sources still have their full text, then shorten them for saving. */
function finished(opts: AgentOptions, answer: string, sources: Source[], steps: AgentStep[]): AgentResult {
  const checked = checkQuotes(answer, sources, opts.said);
  return { answer, sources: storedSources(checked.sources), steps, badQuotes: checked.bad };
}

type TurnEnv = {
  opts: AgentOptions;
  tools: Anthropic.Beta.BetaToolUnion[];
  byName: Map<string, ToolDef>;
  ctx: ToolCtx;
  step: (s: AgentStep) => void;
};

async function runTool(use: Anthropic.Beta.BetaToolUseBlock, env: TurnEnv): Promise<Anthropic.Beta.BetaToolResultBlockParam> {
  const tool = env.byName.get(use.name);
  if (!tool) return { type: "tool_result", tool_use_id: use.id, is_error: true, content: `Unknown tool ${use.name}.` };
  // Inputs stream in early and the SDK's parser forgives cut-off JSON, so check the shape here.
  const parsed = tool.schema.safeParse(use.input);
  if (!parsed.success) {
    return { type: "tool_result", tool_use_id: use.id, is_error: true, content: JSON.stringify({ INVALID_JSON: parsed.error.message }) };
  }
  try {
    const out = await tool.run(parsed.data as never, env.ctx);
    env.step(out.step);
    return { type: "tool_result", tool_use_id: use.id, content: out.content };
  } catch (err) {
    const known = err instanceof ToolInputError || err instanceof HttpError || err instanceof AiError;
    const message = known ? err.message : `The tool failed: ${(err as Error).message}`;
    if (!known) console.error(`agent tool ${use.name}`, err);
    return { type: "tool_result", tool_use_id: use.id, is_error: true, content: message };
  }
}

/** Show each web search Claude ran as a step. */
function noteWebSearches(content: Anthropic.Beta.BetaContentBlock[], step: (s: AgentStep) => void): void {
  content
    .filter((b): b is Anthropic.Beta.BetaServerToolUseBlock => b.type === "server_tool_use" && b.name === "web_search")
    .forEach((b) => {
      // The web_search tool's input is always { query: string }.
      const input = b.input as { query?: string };
      step({ kind: "web", text: `Searched the web for "${short(input.query ?? "")}"` });
    });
}

/**
 * Web citations arrive on text blocks. Rebuild the final answer with [n] marks
 * after each cited passage, and add the pages as sources.
 */
export function answerWithWebCites(content: Anthropic.Beta.BetaContentBlock[], addSource: (s: Omit<Source, "n">) => number): string {
  return content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => {
      const webCites = (b.citations ?? []).filter((c): c is Anthropic.Beta.BetaCitationsWebSearchResultLocation => c.type === "web_search_result_location");
      if (!webCites.length) return b.text;
      const nums = Array.from(
        new Set(webCites.map((c) => addSource({ documentId: "", vaultId: "", filename: c.title ?? c.url, page: 0, text: c.cited_text, kind: "web", url: c.url }))),
      );
      return b.text + nums.map((n) => `[${n}]`).join("");
    })
    .join("");
}

// ---------------------------------------------------------------------------
// Demo agent: no API key. Runs the real Vault tools so the steps are honest.
// ---------------------------------------------------------------------------

async function demoAgent(
  opts: AgentOptions,
  addSource: (s: Omit<Source, "n">) => number,
  step: (s: AgentStep) => void,
  sources: Source[],
  steps: AgentStep[],
  cards: Card[],
): Promise<AgentResult> {
  step({ kind: "plan", text: "Planning the research" });
  const docs = docIds(opts.files);
  const reads = !!opts.vault || docs.length > 0;
  if (reads) {
    const ctx: ToolCtx = { orgId: opts.orgId, vaultId: opts.vault?.id ?? null, docs, userId: opts.worker?.userId ?? "", cards, addSource };
    const work = await demoWork(opts, ctx, step);
    if (work) {
      opts.emit({ type: "delta", text: work });
      return { answer: work, sources: storedSources(sources), steps, cards };
    }
    step((await listFiles.run({} as never, ctx)).step);
    step((await searchVault.run({ query: opts.question } as never, ctx)).step);
  }
  if (opts.sources.web) step({ kind: "web", text: "Web search is off in demo mode" });
  if (opts.sources.edgar) step({ kind: "filing", text: "SEC search is off in demo mode" });
  if (opts.sources.caselaw) step({ kind: "case", text: "Case law search is off in demo mode" });
  if (opts.sources.eulaw) step({ kind: "eulaw", text: "EU law search is off in demo mode" });
  if (opts.sources.statutes) step({ kind: "statute", text: "US Code and CFR search is off in demo mode" });
  const appLines = await demoApps(opts, addSource, step);
  const clauseLines = await demoClauses(opts, addSource, step);
  const earlier = new Set((opts.startSources ?? []).map((s) => s.n));
  const answer = demoChat(opts.question, reads ? sources.filter((s) => !earlier.has(s.n)) : null, opts.mode) + appLines + clauseLines + (await demoFirmLine());
  // One word and the spaces after it. In "a  b" it matches "a  " then "b"; it never matches only spaces.
  // Test: https://regex101.com/?flavor=javascript&flags=g&regex=%5CS%2B%5Cs%2A&testString=a%20%20b
  const words = answer.match(/\S+\s*/g) ?? [answer];
  const written = { text: "" };
  await words.reduce(async (prev, w) => {
    await prev;
    if (opts.signal?.aborted) return;
    written.text += w;
    opts.emit({ type: "delta", text: w });
    await new Promise((r) => setTimeout(r, DEMO_WORD_MS));
  }, Promise.resolve());
  return finished(opts, written.text, sources, steps);
}

const DEMO_WORD_MS = 6;

/** Demo mode still searches connected apps the question names: the search is real, only the writing is canned. */
async function demoApps(opts: AgentOptions, addSource: (s: Omit<Source, "n">) => number, step: (s: AgentStep) => void): Promise<string> {
  const named = (opts.apps ?? []).filter((a) => opts.question.toLowerCase().includes(a.label.toLowerCase()));
  if (!named.length) return "";
  const tool = appSearchTool(named);
  const lines = await named.reduce<Promise<string[]>>(async (prev, a) => {
    const acc = await prev;
    const cited: string[] = [];
    const ctx: ToolCtx = { orgId: opts.orgId, vaultId: null, docs: [], userId: "", cards: [], addSource: (src) => {
      const n = addSource(src);
      cited.push(`${src.filename.slice(a.label.length + ": ".length)} [${n}]`);
      return n;
    } };
    const out = await tool.run({ app: a.app, query: demoQuery(opts.question, a.label) } as never, ctx);
    step(out.step);
    return [...acc, cited.length ? `\n\nFound in ${a.label}: ${cited.join("; ")}.` : `\n\nNothing in ${a.label} matched.`];
  }, Promise.resolve([]));
  return lines.join("");
}

/** Demo mode runs a real playbook check or plans a sample edit when the message asks for one. */
async function demoWork(opts: AgentOptions, ctx: ToolCtx, step: (s: AgentStep) => void): Promise<string> {
  const asked = canWork(opts) ? asksForWork(opts.request ?? opts.question) : null;
  if (!asked) return "";
  const said = (opts.request ?? opts.question).toLowerCase();
  const files = await withOrg(ctx.orgId, async (db) =>
    (await db.query<{ id: string; filename: string }>(`SELECT id, filename FROM documents WHERE ${inReachSql("vault_id", "id")} AND status = 'ready' ORDER BY (id = ANY($2::uuid[])) DESC, filename`, [ctx.vaultId, ctx.docs])).rows,
  );
  const file = files.find((f) => said.includes(f.filename.toLowerCase().split(".")[0])) ?? files[0];
  if (!file) return "";
  if (asked === "playbook") {
    const books = opts.worker?.playbooks ?? [];
    const book = books.find((p) => said.includes(p.name.toLowerCase())) ?? books[0];
    if (!book) return "_Demo mode._ Your firm has no playbooks yet. You can make one in the Library.";
    step((await checkPlaybookTool.run({ playbook_id: book.id, file_id: file.id } as never, ctx)).step);
    return `_Demo mode: no ANTHROPIC_API_KEY is set, so clauses were matched by name only._\n\nI checked ${file.filename} against ${book.name}. The card below shows every rule.`;
  }
  const { paragraphs } = await suggestEdits(ctx.orgId, ctx.userId, file.id, []);
  const edits = await planRedline(opts.question, file.filename, paragraphs);
  if (!edits.length) return `_Demo mode._ There was nothing to change in ${file.filename}.`;
  step((await suggestEditsTool.run({ file_id: file.id, edits } as never, ctx)).step);
  return `_Demo mode: no ANTHROPIC_API_KEY is set, so this is a sample edit._\n\nI suggested ${edits.length === 1 ? "one edit" : `${edits.length} edits`} to ${file.filename}. You can accept or reject each one below.`;
}

/** Demo mode searches the clause library when the question asks for it. */
async function demoClauses(opts: AgentOptions, addSource: (s: Omit<Source, "n">) => number, step: (s: AgentStep) => void): Promise<string> {
  if (!opts.clauses || !mentionsClauses(opts.question)) return "";
  const cited: string[] = [];
  const ctx: ToolCtx = { orgId: opts.orgId, vaultId: null, docs: [], userId: "", cards: [], addSource: (src) => {
    const n = addSource(src);
    cited.push(`${src.filename.slice("Clause library: ".length)} [${n}]`);
    return n;
  } };
  const words = demoQuery(opts.question, "clause").split(" ").filter((w) => !["library", "our", "firm", "saved", "use", "give", "me", "show", "find"].includes(w));
  const out = await searchClauseLibrary.run({ query: words.join(" or ") || "clause" } as never, ctx);
  step(out.step);
  return cited.length ? `\n\nFrom the clause library: ${cited.join("; ")}.` : "\n\nNo saved clause matched.";
}

/** The question asks for the firm's own saved clauses. */
export function mentionsClauses(question: string): boolean {
  const q = question.toLowerCase();
  return ["clause library", "our clause", "saved clause", "our standard", "firm's clause", "our usual"].some((w) => q.includes(w));
}

/** The question without the app's name and small words, as search words. */
function demoQuery(question: string, label: string): string {
  const skip = new Set(["what", "did", "the", "say", "about", "in", "on", "a", "an", "of", "is", "was", "to", label.toLowerCase()]);
  return question
    .toLowerCase()
    .split(" ")
    .map((w) => Array.from(w).filter((ch) => ch.toLowerCase() !== ch.toUpperCase() || (ch >= "0" && ch <= "9")).join(""))
    .filter((w) => w && !skip.has(w))
    .join(" ");
}

/** Shrink sources before saving: the viewer only needs a short quote. */
export function storedSources(sources: Source[]): Source[] {
  return sources.map((s) => ({ ...s, text: s.text.slice(0, STORED_SOURCE_CHARS) }));
}

/**
 * Demo mode for one plan step: list the Vault and search it, with the real tools.
 * Returns every source so far (start sources first) and the steps it took.
 */
export async function demoResearch(orgId: string, vault: { id: string; name: string } | null, query: string, startSources: Source[], attached: ChatFile[] = []): Promise<{ sources: Source[]; steps: AgentStep[] }> {
  if (!vault && !attached.length) return { sources: startSources, steps: [] };
  const vector = await queryVector(query);
  const found = await withOrg(orgId, (db) => searchChunks(db, vault?.id ?? null, query, SEARCH_HITS, { docs: docIds(attached), vector }));
  const fresh = found.filter((h) => !startSources.some((s) => s.documentId === h.document_id && s.page === h.page_no));
  const added = fresh.map((h, i) => ({ documentId: h.document_id, vaultId: h.vault_id, filename: h.filename, page: h.page_no, text: h.text, kind: "vault" as const, n: startSources.length + i + 1 }));
  const files = new Set(found.map((h) => h.filename)).size;
  return {
    sources: storedSources([...startSources, ...added]),
    steps: [{ kind: "search", text: `Searched for "${short(query)}"`, detail: found.length ? `${found.length} passages in ${files} ${files === 1 ? "file" : "files"}` : "No matches" }],
  };
}
