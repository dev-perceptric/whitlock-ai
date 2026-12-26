// Reads a guide's text into blocks. The guides are our own files, so this covers only the Markdown they use, with a few
// additions: [demo] on its own line, [shot name] and a caption for a picture from content/pictures.json, + and ~ for
// pros and cons, questions between [faq] and [/faq], and a quick match between [match] and [/match], where a line such
// as "- Contracts: Whitlock, Spellbook" is an answer and its tools.
import type { MatchQuestion } from "./quick-match";

export type Block =
  | { kind: "h3" | "p"; text: string }
  | { kind: "ul" | "ol"; items: string[] }
  | { kind: "table"; head: string[]; rows: string[][] }
  | { kind: "quote"; blocks: Block[] }
  | { kind: "prompt"; text: string }
  | { kind: "weigh"; pros: string[]; cons: string[] }
  | { kind: "picture"; src: string; alt: string }
  | { kind: "shot"; name: string; caption: string }
  | { kind: "match"; questions: MatchQuestion[] }
  | { kind: "demo" };

export type Question = { q: string; a: string };
/** `n` is the place of a tool on a list, from a heading such as "2. Harvey". */
export type Section = { id: string; n?: number; title: string; blocks: Block[] };
export type GuideText = { intro: Block[]; sections: Section[]; faq: Question[] };

const cells = (row: string) => row.trim().slice(1, -1).split("|").map((c) => c.trim());
const isBullet = (l: string) => l.startsWith("- ");
// Matches a numbered step: "2. Read". Rejects "2.5 hours".
// https://regex101.com/?regex=%5E%5Cd%2B%5C.%20&testString=2.%20Read
const NUMBERED = /^\d+\. /;
const isNumbered = (l: string) => NUMBERED.test(l);
const isWeighed = (l: string) => l.startsWith("+ ") || l.startsWith("~ ");
// Matches a picture on its own line: ![Legora's website](/blog/legora.webp).
// https://regex101.com/?regex=%5E!%5C%5B(.%2B)%5C%5D%5C((.%2B)%5C)%24&testString=!%5BA%20page%5D(%2Fblog%2Fa.webp)
const PICTURE = /^!\[(.+)\]\((.+)\)$/;
// Matches a picture by its name, with its caption: [shot rule-33] The answers are due in 30 days.
// https://regex101.com/?regex=%5E%5C%5Bshot%20(%5B%5Cw-%5D%2B)%5C%5D%20(.%2B)%24&testString=%5Bshot%20rule-33%5D%20The%20answers%20are%20due%20in%2030%20days.
const SHOT = /^\[shot ([\w-]+)\] (.+)$/;

/** The lines from `start` for as long as they pass, and where they end. */
function run(lines: string[], start: number, pass: (line: string) => boolean): [string[], number] {
  let end = start;
  while (end < lines.length && pass(lines[end])) end++;
  return [lines.slice(start, end), end];
}

/** "Q: Who will use it?" and the answers under it. */
function matchQuestions(lines: string[]): MatchQuestion[] {
  const out: MatchQuestion[] = [];
  lines.filter(Boolean).forEach((l) => {
    if (l.startsWith("Q: ")) return out.push({ ask: l.slice(3), answers: [] });
    const [label, tools] = l.slice(2).split(": ");
    return out.at(-1)?.answers.push({ label, tools: tools.split(", ") });
  });
  return out;
}

export function toBlocks(lines: string[]): Block[] {
  const out: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const picture = line.match(PICTURE);
    const shot = line.match(SHOT);
    if (!line.trim()) i++;
    else if (line === "[demo]") {
      out.push({ kind: "demo" });
      i++;
    } else if (line === "[match]") {
      const [asked, end] = run(lines, i + 1, (l) => l !== "[/match]");
      out.push({ kind: "match", questions: matchQuestions(asked) });
      i = end + 1;
    } else if (picture) {
      out.push({ kind: "picture", alt: picture[1], src: picture[2] });
      i++;
    } else if (shot) {
      out.push({ kind: "shot", name: shot[1], caption: shot[2] });
      i++;
    } else if (isWeighed(line)) {
      const [items, end] = run(lines, i, isWeighed);
      const of = (mark: string) => items.filter((l) => l.startsWith(mark)).map((l) => l.slice(2));
      out.push({ kind: "weigh", pros: of("+"), cons: of("~") });
      i = end;
    } else if (line.startsWith("### ")) {
      out.push({ kind: "h3", text: line.slice(4) });
      i++;
    } else if (line === "```") {
      const [text, end] = run(lines, i + 1, (l) => l !== "```");
      out.push({ kind: "prompt", text: text.join("\n") });
      i = end + 1;
    } else if (line.startsWith("|")) {
      const [rows, end] = run(lines, i, (l) => l.startsWith("|"));
      out.push({ kind: "table", head: cells(rows[0]), rows: rows.slice(2).map(cells) });
      i = end;
    } else if (line.startsWith(">")) {
      const [quote, end] = run(lines, i, (l) => l.startsWith(">"));
      out.push({ kind: "quote", blocks: toBlocks(quote.map((l) => l.slice(1).trim())) });
      i = end;
    } else if (isBullet(line)) {
      const [items, end] = run(lines, i, isBullet);
      out.push({ kind: "ul", items: items.map((l) => l.slice(2)) });
      i = end;
    } else if (isNumbered(line)) {
      const [items, end] = run(lines, i, isNumbered);
      out.push({ kind: "ol", items: items.map((l) => l.replace(NUMBERED, "")) });
      i = end;
    } else {
      out.push({ kind: "p", text: line });
      i++;
    }
  }
  return out;
}

export const slugOf = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function questions(text: string): Question[] {
  const lines = text.split("\n").filter(Boolean);
  return lines.flatMap((l, i) => (l.startsWith("Q: ") ? [{ q: l.slice(3), a: lines[i + 1].slice(3) }] : []));
}

export function readGuide(text: string): GuideText {
  const [before, rest = ""] = text.split("[faq]");
  const [faq, after = ""] = rest.split("[/faq]");
  const [intro, ...sections] = `${before}\n${after}`.split(/^## /m);
  return {
    intro: toBlocks(intro.split("\n")),
    sections: sections.map((s) => {
      const [heading, ...lines] = s.split("\n");
      const title = heading.replace(NUMBERED, "");
      return { id: slugOf(title), title, blocks: toBlocks(lines), ...(isNumbered(heading) && { n: Number.parseInt(heading) }) };
    }),
    faq: questions(faq),
  };
}

export type Piece = { text: string; bold?: boolean; href?: string };

// Finds **bold** and [a link](/address).
// https://regex101.com/?regex=%5C*%5C*(.%2B%3F)%5C*%5C*%7C%5C%5B(%5B%5E%5C%5D%5D%2B)%5C%5D%5C((%5B%5E)%5D%2B)%5C)&flags=g&testString=**Add**%20or%20%5Bread%5D(%2Fguides)
const INLINE = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)]+)\)/g;

/** A line of text as plain, bold and linked pieces. */
export function pieces(text: string): Piece[] {
  const out: Piece[] = [];
  let at = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > at) out.push({ text: text.slice(at, m.index) });
    out.push(m[1] ? { text: m[1], bold: true } : { text: m[2], href: m[3] });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}
