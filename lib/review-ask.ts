import "server-only";
import { AiError, aiMode, checkStop, claude, escapeAttr, FALLBACK_BETA, friendly, MODEL, EFFORT, textOf } from "./ai";
import { guardUsage, trackUsage } from "./usage";
import { stems } from "./demo-match";
import { withFirm } from "./firm-profile";

// "Ask about this table": answer a question from the filled cells. Each cell is a numbered
// source, so the answer can cite [n] and the page can jump to that cell.

const MAX_TOKENS = 8000;
const MAX_SOURCES = 600;
const MAX_CELL_CHARS = 600;
const DEMO_HITS = 5;

export type TableCell = { columnId: string; documentId: string; label: string; filename: string; answer: string; quote: string; page: number | null; found: boolean };
export type CellSource = { n: number; columnId: string; documentId: string; label: string; filename: string; answer: string };

const SYSTEM = `You are Whitlock, an AI assistant for lawyers. You answer questions about a review table.
Each <cell> is one answer the review found for one document and one column. Use only these cells.
Cite every fact with the cell's number in square brackets, like [3]. Cite several cells when you compare them.
If the cells do not answer the question, say so plainly. Keep the answer short and use a list when you compare files.`;

export async function askTable(tableName: string, question: string, cells: TableCell[]): Promise<{ answer: string; sources: CellSource[] }> {
  const filled = cells.filter((c) => c.found).slice(0, MAX_SOURCES);
  const sources = filled.map((c, i) => ({ n: i + 1, columnId: c.columnId, documentId: c.documentId, label: c.label, filename: c.filename, answer: c.answer }));
  if (!sources.length) return { answer: "No cells are filled yet. Fill the table first, then ask again.", sources };
  if (aiMode() === "demo") return { answer: demoAnswer(question, sources), sources };
  const xml = filled
    .map(
      (c, i) =>
        `<cell n="${i + 1}" file="${escapeAttr(c.filename)}" column="${escapeAttr(c.label)}"${c.page ? ` page="${c.page}"` : ""}>${c.answer.slice(0, MAX_CELL_CHARS)}${c.quote ? `\nQuote: ${c.quote.slice(0, MAX_CELL_CHARS)}` : ""}</cell>`,
    )
    .join("\n");
  try {
    await guardUsage();
    const res = await claude().beta.messages.create({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      system: await withFirm(SYSTEM),
      output_config: { effort: EFFORT },
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      messages: [{ role: "user", content: `<table name="${escapeAttr(tableName)}">\n${xml}\n</table>\n\nQuestion: ${question}` }],
    });
    await trackUsage(res.usage);
    checkStop(res.stop_reason);
    const answer = textOf(res.content);
    if (!answer) throw new AiError("The AI returned an empty answer.");
    return { answer, sources };
  } catch (err) {
    friendly(err);
  }
}

/** Demo mode: list the cells that share the most words with the question (ties included). */
function demoAnswer(question: string, sources: CellSource[]): string {
  const keys = stems(question);
  const scored = sources
    .map((s) => ({ s, score: keys.filter((k) => `${s.label} ${s.filename} ${s.answer}`.toLowerCase().includes(k)).length }))
    .filter((x) => x.score > 0);
  const top = Math.max(0, ...scored.map((x) => x.score));
  const best = scored.filter((x) => x.score === top).slice(0, DEMO_HITS);
  const head = "_Demo mode: matched by keywords. With an API key, Whitlock reads the whole table._";
  if (!best.length) return `${head}\n\nNo cells match those words.`;
  return [head, "", ...best.map(({ s }) => `- ${s.filename}, ${s.label}: ${s.answer} [${s.n}]`)].join("\n");
}
