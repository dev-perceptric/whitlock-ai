// Reads a guide's text into blocks. The guides are our own files, so this covers only the Markdown they use, with two
// additions: [demo] on its own line, and questions between [faq] and [/faq].

export type Block =
  | { kind: "h3" | "p"; text: string }
  | { kind: "ul" | "ol"; items: string[] }
  | { kind: "table"; head: string[]; rows: string[][] }
  | { kind: "quote"; blocks: Block[] }
  | { kind: "prompt"; text: string }
  | { kind: "demo" };

export type Question = { q: string; a: string };
export type Section = { id: string; title: string; blocks: Block[] };
export type GuideText = { intro: Block[]; sections: Section[]; faq: Question[] };

const cells = (row: string) => row.trim().slice(1, -1).split("|").map((c) => c.trim());
const isBullet = (l: string) => l.startsWith("- ");
// Matches a numbered step: "2. Read". Rejects "2.5 hours".
// https://regex101.com/?regex=%5E%5Cd%2B%5C.%20&testString=2.%20Read
const NUMBERED = /^\d+\. /;
const isNumbered = (l: string) => NUMBERED.test(l);

/** The lines from `start` for as long as they pass, and where they end. */
function run(lines: string[], start: number, pass: (line: string) => boolean): [string[], number] {
  let end = start;
  while (end < lines.length && pass(lines[end])) end++;
  return [lines.slice(start, end), end];
}

export function toBlocks(lines: string[]): Block[] {
  const out: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) i++;
    else if (line === "[demo]") {
      out.push({ kind: "demo" });
      i++;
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
      const [title, ...lines] = s.split("\n");
      return { id: slugOf(title), title, blocks: toBlocks(lines) };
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
