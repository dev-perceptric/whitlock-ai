import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { APIError } from "@anthropic-ai/sdk";
import { z } from "zod";
import { withOrg } from "./db";
import {
  aiMode,
  AiError,
  CHAT_SYSTEM,
  checkStop,
  claude,
  demoChat,
  DRAFT_NOTE,
  EFFORT,
  escapeAttr,
  FALLBACK_BETA,
  friendly,
  MODEL,
  textOf,
  type ChatMode,
  type ChatTurn,
  type Source,
} from "./ai";
import { guardUsage, trackUsage } from "./usage";
import { searchChunks } from "./vaults";
import { readFiling, searchFilings, urlForFilingId } from "./edgar";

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

export type StepKind = "search" | "list" | "read" | "table" | "web" | "filing" | "plan";

export type AgentEvent =
  | { type: "step"; step: AgentStep }
  | { type: "delta"; text: string }
  | { type: "retract" };

export type AgentOptions = {
  orgId: string;
  vault: { id: string; name: string } | null;
  web: boolean;
  edgar: boolean;
  history: ChatTurn[];
  question: string;
  mode: ChatMode;
  emit: (e: AgentEvent) => void;
};

export type AgentResult = { answer: string; sources: Source[]; steps: AgentStep[] };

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
const STEP_QUERY_CHARS = 80;

// ---------------------------------------------------------------------------
// Tools
// ---------------------------------------------------------------------------

const SearchVaultInput = z.object({
  query: z.string().min(1).describe("Words to search for, like 'termination for convenience notice period'."),
  file_id: z.string().optional().describe("Only search this file (an id from list_files)."),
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

type ToolCtx = {
  orgId: string;
  vaultId: string;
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
  const where = s.url ? `url="${escapeAttr(s.url)}"` : `page="${s.page}"`;
  return `<source n="${n}" document="${escapeAttr(s.filename)}" ${where}>\n${body}\n</source>`;
}

const searchVault = defineTool({
  name: "search_vault",
  description:
    "Search the text of every file in the Vault. Returns the best matching passages, each with a source number to cite. " +
    "Use several short searches with different words rather than one long one.",
  schema: SearchVaultInput,
  run: async (input, ctx) => {
    const hits = await withOrg(ctx.orgId, (db) => searchChunks(db, ctx.vaultId, input.query, SEARCH_HITS, input.file_id && isId(input.file_id) ? input.file_id : undefined));
    const parts = hits.map((h) => {
      const s = { documentId: h.document_id, vaultId: ctx.vaultId, filename: h.filename, page: h.page_no, text: h.text, kind: "vault" as const };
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
          WHERE d.vault_id = $1 ORDER BY f.name NULLS FIRST, d.filename`,
        [ctx.vaultId],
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
      step: { kind: "list", text: wanted ? `Listed files in ${input.folder}` : "Listed the Vault's files", detail: `${docs.length} files` },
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
      const doc = await db.query<{ filename: string; page_count: number }>(
        "SELECT filename, page_count FROM documents WHERE id = $1 AND vault_id = $2 AND status = 'ready'",
        [input.file_id, ctx.vaultId],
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
      const s = { documentId: input.file_id, vaultId: ctx.vaultId, filename: data.doc.filename, page: p.page_no, text: p.text, kind: "vault" as const, whole: true };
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
      const n = ctx.addSource({ documentId: c.document_id, vaultId: ctx.vaultId, filename: c.filename, page: c.page_no, text: c.quote, kind: "vault" });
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

const VAULT_TOOLS = [searchVault, listFiles, readFile, readTable];
const EDGAR_TOOLS = [searchFilingsTool, readFilingTool];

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

function agentSystem(opts: AgentOptions): string {
  const have = [
    opts.vault ? `the Vault "${opts.vault.name}" (search_vault, list_files, read_file, read_review_table)` : "",
    opts.web ? "the web (web_search)" : "",
    opts.edgar ? "SEC EDGAR filings (search_filings, read_filing)" : "",
  ].filter(Boolean);
  return `${CHAT_SYSTEM}

You can use tools to look things up in: ${have.join("; ")}.

How to work:
- Plan briefly, then use the tools. Search with a few different phrasings. Read the full pages when a passage looks relevant, since key terms are often defined elsewhere.
- For questions about every file or a comparison, list the files first, then check each one.
- Cite every fact from a tool result with its source number in square brackets, like [3]. Only use numbers that appear in tool results. Web results carry their own citations.
- Stop using tools once you have what you need, then write the answer for the user.`;
}

// ---------------------------------------------------------------------------
// The loop
// ---------------------------------------------------------------------------

export async function runAgent(opts: AgentOptions): Promise<AgentResult> {
  const sources: Source[] = [];
  const steps: AgentStep[] = [];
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

  if (aiMode() === "demo") return demoAgent(opts, addSource, step, sources, steps);

  const tools = [...(opts.vault ? VAULT_TOOLS : []), ...(opts.edgar ? EDGAR_TOOLS : [])];
  const env: TurnEnv = {
    opts,
    tools: [
      ...tools.map(toolParam),
      ...(opts.web ? [{ type: "web_search_20260318" as const, name: "web_search" as const, max_uses: WEB_MAX_USES }] : []),
    ],
    byName: new Map(tools.map((t) => [t.name, t])),
    ctx: { orgId: opts.orgId, vaultId: opts.vault?.id ?? "", addSource },
    step,
  };
  const question = opts.mode === "draft" ? opts.question + DRAFT_NOTE : opts.question;

  // The conversation so far, how many tools ran, and the answer blocks since the last tool round.
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    ...opts.history.map((t) => ({ role: t.role, content: t.content })),
    { role: "user", content: question },
  ];
  let toolCalls = 0;
  let answerBlocks: Anthropic.Beta.BetaContentBlock[] = [];
  let shownText = "";

  async function turn(n: number): Promise<void> {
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
      system: agentSystem(opts),
      tools: env.tools,
      tool_choice: outOfCalls ? { type: "none" } : { type: "auto" },
      output_config: { effort: EFFORT },
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      messages,
    });
    stream.on("text", (delta) => {
      shownText += delta;
      opts.emit({ type: "delta", text: delta });
    });
    try {
      const final = await stream.finalMessage();
      await trackUsage(final.usage);
      return final;
    } catch (err) {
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
    friendly(err);
  }
  const answer = answerWithWebCites(answerBlocks, addSource).trim();
  if (!answer) throw new AiError("The AI returned an empty answer. Try again.");
  return { answer, sources: storedSources(sources), steps };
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
    const message = err instanceof ToolInputError ? err.message : `The tool failed: ${(err as Error).message}`;
    if (!(err instanceof ToolInputError)) console.error(`agent tool ${use.name}`, err);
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
): Promise<AgentResult> {
  step({ kind: "plan", text: "Planning the research" });
  if (opts.vault) {
    const ctx: ToolCtx = { orgId: opts.orgId, vaultId: opts.vault.id, addSource };
    step((await listFiles.run({} as never, ctx)).step);
    step((await searchVault.run({ query: opts.question } as never, ctx)).step);
  }
  if (opts.web) step({ kind: "web", text: "Web search is off in demo mode" });
  if (opts.edgar) step({ kind: "filing", text: "SEC search is off in demo mode" });
  const answer = demoChat(opts.question, opts.vault ? sources : null, opts.mode);
  // One word and the spaces after it. In "a  b" it matches "a  " then "b"; it never matches only spaces.
  // Test: https://regex101.com/?flavor=javascript&flags=g&regex=%5CS%2B%5Cs%2A&testString=a%20%20b
  const words = answer.match(/\S+\s*/g) ?? [answer];
  await words.reduce(async (prev, w) => {
    await prev;
    opts.emit({ type: "delta", text: w });
    await new Promise((r) => setTimeout(r, DEMO_WORD_MS));
  }, Promise.resolve());
  return { answer, sources: storedSources(sources), steps };
}

const DEMO_WORD_MS = 6;

/** Shrink sources before saving: the viewer only needs a short quote. */
export function storedSources(sources: Source[]): Source[] {
  return sources.map((s) => ({ ...s, text: s.text.slice(0, STORED_SOURCE_CHARS) }));
}
