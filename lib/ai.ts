import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------
// Real mode: ANTHROPIC_API_KEY is set. Calls Claude.
// Demo mode: no key. Returns simple, clearly labeled answers built from the
// documents, so the whole app can be clicked through and tested without a key.

export const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";
const EFFORT = (process.env.ANTHROPIC_EFFORT || "medium") as "low" | "medium" | "high" | "xhigh" | "max";

// Server-side refusal fallback: if the model declines a request, the API retries it
// on a fallback model in the same call.
const FALLBACK_BETA = "server-side-fallback-2026-07-01";

export function aiMode(): "claude" | "demo" {
  return process.env.ANTHROPIC_API_KEY ? "claude" : "demo";
}

let client: Anthropic | null = null;
function claude(): Anthropic {
  if (!client) client = new Anthropic();
  return client;
}

export class AiError extends Error {}

function textOf(content: Anthropic.Beta.BetaContentBlock[]): string {
  return content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();
}

function checkStop(stopReason: string | null): void {
  if (stopReason === "refusal") throw new AiError("The AI declined this request. Try rewording it.");
  if (stopReason === "max_tokens") throw new AiError("The answer was too long and got cut off. Try a narrower request.");
}

function friendly(err: unknown): never {
  if (err instanceof AiError) throw err;
  if (err instanceof Anthropic.AuthenticationError) throw new AiError("The Anthropic API key is not valid.");
  if (err instanceof Anthropic.RateLimitError) throw new AiError("The AI is busy (rate limited). Try again in a minute.");
  if (err instanceof Anthropic.BadRequestError) throw new AiError(`The AI rejected the request: ${err.message}`);
  if (err instanceof Anthropic.APIError) throw new AiError(`AI service error (${err.status ?? "network"}). Try again.`);
  throw err;
}

// ---------------------------------------------------------------------------
// Chat
// ---------------------------------------------------------------------------

export type Source = {
  n: number;
  documentId: string;
  vaultId: string;
  filename: string;
  page: number;
  text: string;
};

export type ChatTurn = { role: "user" | "assistant"; content: string };

const CHAT_SYSTEM = `You are Whitlock, an AI assistant for lawyers and legal staff.

How to answer:
- Be accurate, clear, and direct. Use plain English and short paragraphs or lists.
- When document excerpts are provided, base your answer on them and cite each claim with its source number in square brackets, like [1] or [2][3]. Only cite numbers that appear in the provided sources.
- If the excerpts do not contain the answer, say so plainly. Do not guess or invent facts, quotes, cases, or citations.
- You help with legal work but do not replace a lawyer's judgment. Flag real uncertainty when it matters.`;

function formatSources(sources: Source[]): string {
  return sources
    .map((s) => `<source n="${s.n}" document="${escapeAttr(s.filename)}" page="${s.page}">\n${s.text}\n</source>`)
    .join("\n\n");
}

function escapeAttr(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

export async function answerChat(history: ChatTurn[], question: string, sources: Source[] | null): Promise<string> {
  if (aiMode() === "demo") return demoChat(question, sources);

  const userContent =
    sources === null
      ? question
      : sources.length === 0
        ? `No document excerpts matched this question in the selected Vault.\n\nQuestion: ${question}`
        : `Document excerpts from the selected Vault:\n\n${formatSources(sources)}\n\nQuestion: ${question}`;

  const messages: Anthropic.Beta.BetaMessageParam[] = [
    ...history.map((t) => ({ role: t.role, content: t.content })),
    { role: "user", content: userContent },
  ];

  try {
    const res = await claude().beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      system: CHAT_SYSTEM,
      output_config: { effort: EFFORT },
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      messages,
    });
    checkStop(res.stop_reason);
    const text = textOf(res.content);
    if (!text) throw new AiError("The AI returned an empty answer. Try again.");
    return text;
  } catch (err) {
    friendly(err);
  }
}

function demoChat(question: string, sources: Source[] | null): string {
  const note = "_Demo mode: no ANTHROPIC_API_KEY is set, so this answer was built without AI._";
  if (sources === null) {
    return `${note}\n\nYou asked: "${question}"\n\nAdd an Anthropic API key to get real answers. To ask about documents, start a chat from a Vault.`;
  }
  if (sources.length === 0) {
    return `${note}\n\nNo passages in this Vault matched your question. Try different words.`;
  }
  const lines = sources.slice(0, 3).map((s) => `- ${s.text.slice(0, 220).trim()}... [${s.n}]`);
  return `${note}\n\nThese passages matched your question best:\n\n${lines.join("\n")}`;
}

// ---------------------------------------------------------------------------
// Review table cells
// ---------------------------------------------------------------------------

const CellSchema = z.object({
  found: z.boolean().describe("true if the document answers the question"),
  answer: z.string().describe("Short answer, at most 2 sentences. Empty if not found."),
  quote: z.string().describe("Exact sentence copied word for word from the document that supports the answer. Empty if not found."),
  page: z.number().int().describe("Page number of the quote. 0 if not found."),
});

export type CellResult = { found: boolean; answer: string; quote: string; page: number | null; note: string };

// About 100K tokens of document text per call. Longer documents are cut, and the
// cell says so, so a lawyer never mistakes a partial read for a full one.
const MAX_DOC_CHARS = 400_000;

function pagesForPrompt(pages: string[]): { text: string; note: string } {
  let total = 0;
  const parts: string[] = [];
  let lastPage = 0;
  for (let i = 0; i < pages.length; i++) {
    const block = `<page n="${i + 1}">\n${pages[i]}\n</page>`;
    if (total + block.length > MAX_DOC_CHARS) break;
    parts.push(block);
    total += block.length;
    lastPage = i + 1;
  }
  const note = lastPage < pages.length ? `Only pages 1-${lastPage} of ${pages.length} were read (document too long).` : "";
  return { text: parts.join("\n"), note };
}

export async function reviewCell(question: string, filename: string, pages: string[]): Promise<CellResult> {
  const { text, note } = pagesForPrompt(pages);
  if (!text.trim() || pages.every((p) => !p.trim())) {
    return { found: false, answer: "", quote: "", page: null, note: "No text could be read from this document." };
  }
  if (aiMode() === "demo") return { ...demoCell(question, pages), note: joinNotes("Demo mode", note) };

  try {
    const res = await claude().beta.messages.parse({
      model: MODEL,
      max_tokens: 4000,
      output_config: { effort: "low", format: betaZodOutputFormat(CellSchema) },
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      system:
        "You extract answers from legal documents for a review table. Answer only from the document. " +
        "The quote must be copied exactly from the document text. If the document does not answer the question, set found to false.",
      messages: [
        {
          role: "user",
          content: `<document name="${escapeAttr(filename)}">\n${text}\n</document>\n\nQuestion: ${question}`,
        },
      ],
    });
    checkStop(res.stop_reason);
    const out = res.parsed_output;
    if (!out) throw new AiError("The AI did not return a valid answer.");
    const page = out.found && out.page >= 1 && out.page <= pages.length ? out.page : null;
    const quote = out.found ? out.quote : "";
    // Flag quotes we cannot find in the page text, so reviewers check them.
    const quoteNote = quote && page && !normalize(pages[page - 1]).includes(normalize(quote)) ? "Quote not found word for word on that page; please verify." : "";
    return { found: out.found, answer: out.found ? out.answer : "", quote, page, note: joinNotes(note, quoteNote) };
  } catch (err) {
    friendly(err);
  }
}

function normalize(s: string): string {
  return s.replace(/\s+/g, " ").trim().toLowerCase();
}

function joinNotes(...notes: string[]): string {
  return notes.filter(Boolean).join(" ");
}

const STOP = new Set(
  "what which when where does this that with from have there their about would could should shall will into under over than then them they these those your yours ours other such each only also been being were is are the and for any all not but can may who whom how why".split(
    " ",
  ),
);

// Crude stems ("governs" and "governed" both become "gover") so demo matching is less literal.
function keywords(q: string): string[] {
  const words = (q.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((w) => w.length > 2 && !STOP.has(w));
  return Array.from(new Set(words.map((w) => w.slice(0, 5))));
}

function demoCell(question: string, pages: string[]): Omit<CellResult, "note"> {
  const words = keywords(question);
  let best = { score: 0, sentence: "", page: 0 };
  pages.forEach((p, i) => {
    for (const sentence of p.split(/(?<=[.!?])\s+|\n+/)) {
      const lower = sentence.toLowerCase();
      const score = words.filter((w) => lower.includes(w)).length;
      if (score > best.score) best = { score, sentence: sentence.trim(), page: i + 1 };
    }
  });
  if (!best.score) return { found: false, answer: "", quote: "", page: null };
  return { found: true, answer: best.sentence.slice(0, 200), quote: best.sentence, page: best.page };
}

// ---------------------------------------------------------------------------
// Workflow steps
// ---------------------------------------------------------------------------

export async function runStep(stepTitle: string, prompt: string): Promise<string> {
  if (aiMode() === "demo") {
    return `_Demo mode: no ANTHROPIC_API_KEY is set._\n\nStep "${stepTitle}" would send this prompt to Claude:\n\n${prompt.slice(0, 600)}${prompt.length > 600 ? "..." : ""}`;
  }
  try {
    const res = await claude().beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      system: CHAT_SYSTEM,
      output_config: { effort: EFFORT },
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      messages: [{ role: "user", content: prompt }],
    });
    checkStop(res.stop_reason);
    const text = textOf(res.content);
    if (!text) throw new AiError("The AI returned an empty answer.");
    return text;
  } catch (err) {
    friendly(err);
  }
}

// ---------------------------------------------------------------------------
// Personal injury: chronology facts and demand letter sections
// ---------------------------------------------------------------------------

export type FactKind = "visit" | "bill" | "injury" | "event";

export type ExtractedFact = {
  kind: FactKind;
  date: string | null; // YYYY-MM-DD
  provider: string;
  summary: string;
  amount: number | null;
  quote: string;
  page: number | null;
  needsReview: boolean;
  note: string;
};

const FactsSchema = z.object({
  facts: z.array(
    z.object({
      kind: z.enum(["visit", "bill", "injury", "event"]).describe(
        "visit = a medical appointment or treatment; bill = a charge or invoice line; injury = a diagnosis; event = the accident or anything else that matters",
      ),
      date: z.string().describe("Date of service or event as YYYY-MM-DD. Empty if the record gives no date."),
      provider: z.string().describe("Doctor, clinic or hospital name. Empty if unknown."),
      summary: z.string().describe("One plain sentence: what happened, what was found, or what was billed."),
      amount: z.number().describe("Billed amount in dollars for bills. 0 for everything else."),
      quote: z.string().describe("Exact text copied word for word from the page that supports this fact."),
      page: z.number().int().describe("Page number of the quote."),
    }),
  ),
});

const EXTRACT_SYSTEM =
  "You build medical chronologies for personal injury lawyers. Read the record and list every medical visit, " +
  "diagnosis, procedure, bill, and the accident itself. Use only what the document says. Copy each quote exactly " +
  "from the page text. Never guess a date or an amount: leave the date empty and the amount 0 when the record does not give one. " +
  "For bills, list each provider's charges once, using the total for that provider when the record shows one.";

export async function extractFacts(filename: string, pages: string[]): Promise<{ facts: ExtractedFact[]; note: string }> {
  const { text, note } = pagesForPrompt(pages);
  if (!text.trim() || pages.every((p) => !p.trim())) return { facts: [], note: "No text could be read from this document." };
  if (aiMode() === "demo") return { facts: demoFacts(filename, pages), note: joinNotes("Demo mode", note) };

  try {
    const res = await claude().beta.messages.parse({
      model: MODEL,
      max_tokens: 32000,
      output_config: { effort: "low", format: betaZodOutputFormat(FactsSchema) },
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      system: EXTRACT_SYSTEM,
      messages: [{ role: "user", content: `<document name="${escapeAttr(filename)}">\n${text}\n</document>` }],
    });
    checkStop(res.stop_reason);
    const out = res.parsed_output;
    if (!out) throw new AiError("The AI did not return a valid chronology.");
    const facts = out.facts.slice(0, 300).map((f) => checkFact(f, pages));
    return { facts, note };
  } catch (err) {
    friendly(err);
  }
}

function checkFact(f: z.infer<typeof FactsSchema>["facts"][number], pages: string[]): ExtractedFact {
  const page = f.page >= 1 && f.page <= pages.length ? f.page : null;
  const date = validDate(f.date);
  const notes: string[] = [];
  if (!date) notes.push("No date found in the record.");
  if (!page) notes.push("Page number is missing.");
  else if (f.quote && !normalize(pages[page - 1]).includes(normalize(f.quote))) notes.push("Quote not found word for word on that page.");
  return {
    kind: f.kind,
    date,
    provider: f.provider.slice(0, 200),
    summary: f.summary.slice(0, 1000) || "(No summary)",
    amount: f.kind === "bill" && f.amount > 0 ? Math.round(f.amount * 100) / 100 : null,
    quote: f.quote.slice(0, 2000),
    page,
    needsReview: notes.length > 0,
    note: notes.join(" "),
  };
}

export function validDate(s: string | null | undefined): string | null {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? null : s;
}

const MONTHS = "january february march april may june july august september october november december".split(" ");

/** Find the first date in a line: 03/14/2026, 2026-03-14, or March 14, 2026. */
export function findDate(s: string): string | null {
  let m = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(s);
  if (m) return validDate(`${m[1]}-${m[2]}-${m[3]}`);
  m = /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/.exec(s);
  if (m) return validDate(`${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`);
  m = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})\b/i.exec(s);
  if (m) {
    const month = MONTHS.findIndex((x) => x.startsWith(m![1].toLowerCase())) + 1;
    return validDate(`${m[3]}-${String(month).padStart(2, "0")}-${m[2].padStart(2, "0")}`);
  }
  return null;
}

function findAmount(s: string): number | null {
  const m = /\$\s?(\d{1,3}(?:,\d{3})*(?:\.\d{2})?|\d+(?:\.\d{2})?)/.exec(s);
  return m ? Number(m[1].replace(/,/g, "")) : null;
}

/** Demo mode: pull dated lines and dollar amounts out of the text without AI. */
function demoFacts(filename: string, pages: string[]): ExtractedFact[] {
  const fallbackProvider = filename.replace(/\.[a-z0-9]+$/i, "");
  const out: ExtractedFact[] = [];
  pages.forEach((page, i) => {
    const providerLine = /^(?:provider|facility|physician|doctor|clinic)\s*:\s*(.+)$/im.exec(page);
    const provider = (providerLine?.[1] ?? fallbackProvider).trim().slice(0, 200);
    for (const raw of page.split(/\n+|(?<=[.!?])\s+/)) {
      const line = raw.trim();
      if (line.length < 8 || out.length >= 60) continue;
      const date = findDate(line);
      const amount = findAmount(line);
      if (!date && amount === null) continue;
      const kind: FactKind = amount !== null ? "bill" : /diagnos|fracture|strain|sprain|tear|herniat|injur/i.test(line) ? "injury" : "visit";
      out.push({
        kind,
        date,
        provider,
        summary: line.slice(0, 240),
        amount,
        quote: line,
        page: i + 1,
        needsReview: !date,
        note: date ? "" : "No date found in the record.",
      });
    }
  });
  return out;
}

export type DemandTone = "standard" | "persuasive" | "concise";

export type DraftInput = {
  sectionTitle: string;
  guidance: string;
  matter: string; // case details, already formatted
  facts: { n: number; date: string | null; kind: string; provider: string; summary: string; amount: number | null; quote: string }[];
  specialsTotal: number;
  tone: DemandTone;
  instruction: string;
  current: string;
};

const DEMAND_SYSTEM = `You draft sections of personal injury demand letters for plaintiff lawyers. The letter goes to the at-fault driver's insurance adjuster.

Rules:
- Use only the case details and numbered facts provided. Never invent injuries, dates, providers, amounts, or quotes.
- Cite the facts you rely on with their numbers in square brackets, like [3] or [2][5]. Only cite numbers that appear in the list.
- Write in clear, professional prose that a claims adjuster can read quickly. Use the client's name. Use dollar figures exactly as given.
- If a fact you would need is missing, write a short bracketed placeholder such as [CONFIRM: wage loss amount] for the lawyer to fill in.
- Return only the section body. Do not add the section title, a greeting, or a signature unless the section asks for one.`;

const TONE_NOTE: Record<DemandTone, string> = {
  standard: "Tone: firm, factual, and professional.",
  persuasive: "Tone: more persuasive. Stress how the injuries changed the client's daily life and why the claim is worth the full amount, while staying factual.",
  concise: "Tone: concise. Keep it short and tight, about half the usual length, with no repetition.",
};

function formatFacts(facts: DraftInput["facts"]): string {
  return facts
    .map((f) => {
      const parts = [f.date ?? "undated", f.kind, f.provider, f.summary, f.amount !== null ? `$${f.amount.toFixed(2)}` : ""].filter(Boolean);
      return `[${f.n}] ${parts.join(" | ")}`;
    })
    .join("\n");
}

export async function draftSection(input: DraftInput): Promise<string> {
  if (aiMode() === "demo") return demoSection(input);
  const prompt = [
    `<case>\n${input.matter}\nMedical specials total: $${money(input.specialsTotal)}\n</case>`,
    `<facts>\n${formatFacts(input.facts) || "(No facts have been extracted yet.)"}\n</facts>`,
    input.current ? `<current_draft>\n${input.current}\n</current_draft>` : "",
    `Write the "${input.sectionTitle}" section. ${input.guidance}`,
    TONE_NOTE[input.tone],
    input.instruction ? `Lawyer's instruction for this draft: ${input.instruction}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  try {
    const res = await claude().beta.messages.create({
      model: MODEL,
      max_tokens: 8000,
      system: DEMAND_SYSTEM,
      output_config: { effort: EFFORT },
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      messages: [{ role: "user", content: prompt }],
    });
    checkStop(res.stop_reason);
    const text = textOf(res.content);
    if (!text) throw new AiError("The AI returned an empty section. Try again.");
    return text;
  } catch (err) {
    friendly(err);
  }
}

export function money(n: number): string {
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Demo mode: a plain template filled from the facts, so the editor can be tried without a key. */
function demoSection(input: DraftInput): string {
  // The sidebar already says demo mode is on, so the draft itself stays clean.
  const visits = input.facts.filter((f) => f.kind === "visit" || f.kind === "injury");
  const bills = input.facts.filter((f) => f.kind === "bill" && f.amount !== null);
  const list = (fs: DraftInput["facts"]) => fs.slice(0, 8).map((f) => `- ${f.date ?? "Undated"}: ${f.summary} [${f.n}]`).join("\n");
  const field = (k: string) => new RegExp(`^${k}: (.+)$`, "m").exec(input.matter)?.[1] ?? "";
  const client = field("Client") || "our client";
  const insurer = field("Insurance company");
  const when = field("Date of loss");
  const t = input.sectionTitle.toLowerCase();
  let body: string;
  if (t.includes("special")) {
    body = bills.length
      ? `${client} has incurred the following medical expenses to date:\n\n| Provider | Date | Amount |\n|---|---|---|\n${bills.map((b) => `| ${b.provider || "Unknown"} | ${b.date ?? "Undated"} | $${money(b.amount!)} [${b.n}] |`).join("\n")}\n\nTotal medical specials: $${money(input.specialsTotal)}.`
      : "No bills have been found in the records yet. [CONFIRM: medical bills]";
  } else if (t.includes("treatment")) {
    body = visits.length
      ? `The records show the following course of care for ${client}:\n\n${list(visits)}`
      : "No treatment records have been found yet. [CONFIRM: treatment history]";
  } else if (t.includes("demand")) {
    const amount = field("Settlement demand amount") || "[CONFIRM: demand amount]";
    body = `To resolve this claim, we demand ${amount}. Medical specials alone total $${money(input.specialsTotal)}. This offer remains open for 30 days from the date of this letter.`;
  } else if (t.includes("pain")) {
    const first = visits[0];
    const last = visits[visits.length - 1];
    body = first
      ? `${client} has been in treatment since ${first.date ?? "the incident"} [${first.n}], with care continuing through ${last.date ?? "today"} [${last.n}]. The injuries have limited daily activities and work throughout recovery. [CONFIRM: impact on work and daily life]`
      : `${client}'s injuries have limited daily activities and work. [CONFIRM: impact on work and daily life]`;
  } else {
    const incident = field("Incident") || "[CONFIRM: how the incident happened]";
    const seen = visits[0] ? ` ${client} was first seen for treatment on ${visits[0].date ?? "the day of the incident"} [${visits[0].n}].` : "";
    const to = insurer ? ` Your insured is responsible for this collision, and we are writing to ${insurer} to resolve the claim.` : "";
    body = `This firm represents ${client} for injuries from the incident on ${when || "[CONFIRM: date of loss]"}. ${incident}${to}${seen}`;
  }
  return body;
}
