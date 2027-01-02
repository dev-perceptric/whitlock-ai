import { placeName } from "./sections";
import type { Source } from "./ai";
import { asData, escapeAttr } from "./as-data";
import { isCiteMark } from "./cite-marks";
import type { RuleResult } from "./playbooks";
import type { PlannedEdit } from "./redline";
import { fold } from "./textmatch";

// Checks and tidying for a finished chat answer. Plain functions, safe in the browser too.

/** Extra facts kept with an answer. */
export type AnswerNotes = {
  stopped?: boolean;
  /** Why a "remember ..." note was not saved, or not saved in full. */
  memory?: string;
  /** Quoted wording that is in none of the sources. */
  badQuotes?: string[];
  /** The answer is a question for the person, with these choices. */
  choices?: string[];
  /** Work done on files while answering, shown under the answer. */
  cards?: Card[];
  /** On a question: the part of an earlier answer it is about. */
  quote?: string;
  /** On a question: files sent with it. */
  files?: ChatFile[];
};

type FileRef = { documentId: string; vaultId: string; filename: string };
/** A playbook check, or suggested edits to one file. The person accepts or rejects each edit. */
export type Card =
  | (FileRef & { kind: "playbook"; playbookId: string; playbook: string; results: (RuleResult & { usuallySkipped?: boolean })[]; /** What in the file could not be read. */ unread?: string })
  | (FileRef & { kind: "edits"; edits: PlannedEdit[] });

const CARD_EDIT_CHARS = 300;

/** What the cards under an earlier answer said, so a follow-up such as "make edit 2 shorter" makes sense to the AI. */
export function cardNote(cards: Card[] = []): string {
  const lines = cards.map((c) =>
    c.kind === "edits"
      ? `Suggested edits to ${c.filename} (file_id ${c.documentId}):\n${c.edits.map((e, i) => `${i + 1}. "${e.find.slice(0, CARD_EDIT_CHARS)}" to "${e.replace.slice(0, CARD_EDIT_CHARS)}"`).join("\n")}`
      : `${c.playbook} check of ${c.filename} (file_id ${c.documentId}):\n${c.results.map((r) => `- ${r.clause}: ${r.status}. ${r.reason.slice(0, CARD_EDIT_CHARS)}`).join("\n")}`,
  );
  return lines.length ? `\n\n<shown_to_user>\n${asData(lines.join("\n\n"))}\n</shown_to_user>` : "";
}

/** Put edits on the file's card. A new edit to the same wording replaces the earlier one. */
export function addEditCard(cards: Card[], file: FileRef, edits: PlannedEdit[]): void {
  const card = cards.find((c): c is Extract<Card, { kind: "edits" }> => c.kind === "edits" && c.documentId === file.documentId);
  if (!card) {
    cards.push({ ...file, kind: "edits", edits });
    return;
  }
  const key = (e: PlannedEdit) => `${e.paragraph ?? ""}:${e.find}`;
  const again = new Map(edits.map((e) => [key(e), e]));
  card.edits = [...card.edits.map((e) => again.get(key(e)) ?? e), ...edits.filter((e) => !card.edits.some((x) => key(x) === key(e)))];
}

/** A file attached to a question. */
export type ChatFile = { id: string; name: string; vaultId: string };

export const MAX_QUOTE_CHARS = 2000;

/** A question as the AI reads it: the selected passage and the attached files, then the words typed. */
export function askText(text: string, notes: Pick<AnswerNotes, "quote" | "files">): string {
  const parts = [
    notes.quote && `The user selected this part of an earlier answer and is asking about it:\n<selected>\n${asData(notes.quote)}\n</selected>`,
    notes.files?.length && `The user attached these files to this message:\n${notes.files.map((f) => `<attached name="${escapeAttr(f.name)}" file_id="${escapeAttr(f.id)}"/>`).join("\n")}`,
  ].filter(Boolean);
  return parts.length ? `${parts.join("\n\n")}\n\n${text}` : text;
}

type Turn = { role: "user" | "assistant"; content: string; sources: Source[] };
type NotedTurn = Turn & { notes: AnswerNotes };

// A citation mark. In "see [2][14]" it matches "[2]" and "[14]"; rejects "[a]".
// https://regex101.com/?regex=%5C%5B(%5Cd%7B1%2C3%7D)%5C%5D&flags=g&testString=see%20%5B2%5D%5B14%5D%20and%20%5Ba%5D
const CITE = /\[(\d{1,3})\]/g;
// Quoted wording on one line, with any quoted terms inside it. Matches “the notice period”, “pay the “Base Rent” monthly”
// and "the notice period"; rejects a lone ".
// https://regex101.com/?regex=%E2%80%9C((%3F%3A%5B%5E%E2%80%9C%E2%80%9D%5Cn%5D%7C%E2%80%9C%5B%5E%E2%80%9C%E2%80%9D%5Cn%5D*%E2%80%9D)%2B)%E2%80%9D%7C%22(%5B%5E%22%5Cn%5D%2B)%22&flags=g&testString=%E2%80%9Cpay%20the%20%E2%80%9CBase%20Rent%E2%80%9D%20monthly%E2%80%9D%20and%20%22x%20y%22
const QUOTED = /“((?:[^“”\n]|“[^“”\n]*”)+)”|"([^"\n]+)"/g;
// Where a writer changed or cut a quote. Matches "..." and "[T]"; rejects "(T)" and ".".
// https://regex101.com/?regex=%5C.%7B3%2C%7D%7C%E2%80%A6%7C%5C%5B%5B%5E%5C%5D%5D*%5C%5D&flags=g&testString=%5BT%5Dhe%20rent%20...%20due.
const CHANGED = /\.{3,}|…|\[[^\]]*\]/g;
// Punctuation and spaces at either end. Matches the "." in "due."; nothing in "due".
// https://regex101.com/?regex=%5E%5B%5Cs.%2C%3B%3A*_%5D%2B%7C%5B%5Cs.%2C%3B%3A*_%5D%2B%24&flags=g&testString=%20due.
const EDGES = /^[\s.,;:*_]+|[\s.,;:*_]+$/g;

/** Shorter quotes are defined terms and headings, such as “Effective Date”. */
const MIN_QUOTE_WORDS = 5;
const MAX_BAD_QUOTES = 10;
const COPY_QUOTE_CHARS = 300;

/** Quoted wording long enough to check, with the text that follows it. */
const quotesIn = (answer: string) =>
  Array.from(answer.matchAll(QUOTED), (m) => ({ quote: m[1] ?? m[2], after: answer.slice(m.index + m[0].length) })).filter(({ quote }) => quote.trim().split(" ").length >= MIN_QUOTE_WORDS);

/** The quotes of an answer that were checked and found, so a later answer may repeat them. */
export function goodQuotes(answer: string, bad: string[] = []): string[] {
  // A full list may have left some out.
  if (bad.length >= MAX_BAD_QUOTES) return [];
  return quotesIn(answer).flatMap(({ quote }) => (bad.includes(quote) ? [] : [quote]));
}

/**
 * Wording a new answer may quote without a source: what the person wrote, and quotes from earlier
 * answers that were found in their sources. Other words of an earlier answer are the AI's own.
 */
export function saidSoFar(question: string, turns: NotedTurn[]): string {
  const earlier = turns.flatMap((t) => (t.role === "user" ? [t.content] : t.sources.length ? goodQuotes(t.content, t.notes.badQuotes) : []));
  return [question, ...earlier].join("\n");
}

const plain = (s: string) => fold(s).text.toLowerCase();
const pieces = (quote: string) => quote.split(CHANGED).map((p) => p.replace(EDGES, "")).filter(Boolean);

/**
 * Look for every quoted passage in the sources. A found quote is saved on its source, so
 * opening the source highlights that exact wording. The others are returned in `bad`.
 * `said` is text the quote may also come from (see saidSoFar).
 */
export function checkQuotes(answer: string, sources: Source[], said: string): { sources: Source[]; bad: string[] } {
  if (!sources.length) return { sources, bad: [] };
  const texts = sources.map((s) => plain(s.text));
  const own = plain(said);
  const has = (text: string, quote: string) => pieces(quote).every((p) => text.includes(plain(p).trim()));
  const quotes = quotesIn(answer);
  const checked = quotes.map(({ quote, after }) => {
    const next = Number(after.match(/\[(\d{1,3})\]/)?.[1]);
    const cited = sources.findIndex((s) => s.n === next);
    const at = cited >= 0 && has(texts[cited], quote) ? cited : texts.findIndex((t) => has(t, quote));
    return { quote, at, own: at < 0 && has(own, quote) };
  });
  const bad = checked.filter((c) => c.at < 0 && !c.own).map((c) => c.quote);
  return {
    sources: sources.map((s, i) => {
      const hit = checked.find((c) => c.at === i);
      const longest = hit && pieces(hit.quote).reduce((a, b) => (b.length > a.length ? b : a), "");
      return longest ? { ...s, quote: longest } : s;
    }),
    bad: Array.from(new Set(bad)).slice(0, MAX_BAD_QUOTES),
  };
}

const numbersOf = (sources: Source[]) => new Set(sources.map((s) => s.n));

/** The source numbers a text cites, in the order they first appear. */
export function citedNumbers(text: string, sources: Source[]): Set<number> {
  const known = numbersOf(sources);
  return new Set(Array.from(text.matchAll(CITE)).flatMap((m) => (isCiteMark(text, m.index, Number(m[1]), known) ? [Number(m[1])] : [])));
}

/** Change the number in each citation mark and leave every other bracketed number alone. */
function renumber(text: string, sources: Source[], to: (n: number) => number): string {
  const known = numbersOf(sources);
  return text.replace(CITE, (mark, n: string, at: number) => (isCiteMark(text, at, Number(n), known) ? `[${to(Number(n))}]` : mark));
}

/** Keep the cited sources and number them 1, 2, 3 in the order they are used. Other bracketed numbers, such as "within [30] days", stay as written. */
export function tidyCitations(answer: string, sources: Source[]): { content: string; sources: Source[] } {
  if (!sources.length) return { content: answer, sources };
  const known = new Map(sources.map((s) => [s.n, s]));
  const order = Array.from(citedNumbers(answer, sources));
  const content = renumber(answer, sources, (n) => order.indexOf(n) + 1);
  return { content, sources: order.flatMap((n, i) => (known.has(n) ? [{ ...known.get(n)!, n: i + 1 }] : [])) };
}

/** Sources from earlier answers, numbered once across the thread, with the thread's marks rewritten to match. */
export function carrySources(turns: Turn[]): { history: { role: "user" | "assistant"; content: string }[]; sources: Source[] } {
  const sources: Source[] = [];
  const idOf = (s: Source) => `${s.url ?? s.documentId}|${s.page}|${s.text}`;
  const history = turns.map((t) => {
    const map = new Map(
      t.sources.map((s) => {
        const found = sources.find((x) => idOf(x) === idOf(s));
        if (found) return [s.n, found.n];
        sources.push({ ...s, n: sources.length + 1 });
        return [s.n, sources.length];
      }),
    );
    return { role: t.role, content: renumber(t.content, t.sources, (n) => map.get(n) ?? n) };
  });
  return { history, sources };
}

const whereOf = (s: Source) => (s.url ? `${s.filename}, ${s.url}` : [s.filename, placeName(s)].filter(Boolean).join(", "));

/** The answer with its list of sources, ready to paste into an email or a memo. */
export function copyText(content: string, sources: Source[]): string {
  if (!sources.length) return content;
  const lines = sources.map((s) => `[${s.n}] ${whereOf(s)}${s.quote ? `: “${s.quote.slice(0, COPY_QUOTE_CHARS)}”` : ""}`);
  return `${content}\n\nSources\n${lines.join("\n")}`;
}
