// Turns a Markdown draft into the editor's document and back again.
// It covers what components/Markdown.tsx and lib/docx.ts can show, so the panel, the thread and the
// Word file always agree. Anything it doesn't know stays as plain text, so no words are lost.

export type Mark = { type: string };
export type DocNode = { type: string; attrs?: Record<string, unknown>; content?: DocNode[]; text?: string; marks?: Mark[] };

const TITLE_CHARS = 60;

// A Markdown heading line. In "# Mutual NDA\n..." it captures "Mutual NDA"; rejects "Text # not a heading".
// Test: https://regex101.com/?flavor=javascript&flags=m&regex=%5E%23%7B1%2C3%7D%5Cs%2B%28.%2B%29%24&testString=%23%20Mutual%20NDA%0AText%20%23%20not%20a%20heading
const TITLE_RE = /^#{1,3}\s+(.+)$/m;
// A heading of any level. In "## 2. Term" it captures "##" and "2. Term"; rejects "#hashtag".
// Test: https://regex101.com/?flavor=javascript&regex=%5E%28%23%7B1%2C6%7D%29%5Cs%2B%28.%2A%29%24&testString=%23%23%202.%20Term%0A%23hashtag
const HEADING_RE = /^(#{1,6})\s+(.*)$/;
// A bullet item. In "- Parties" it captures "Parties"; rejects "-5 days".
// Test: https://regex101.com/?flavor=javascript&regex=%5E%5Cs%2A%5B-%2A%E2%80%A2%5D%5Cs%2B%28.%2A%29%24&testString=-%20Parties%0A-5%20days
const BULLET_RE = /^\s*[-*•]\s+(.*)$/;
// A numbered item. In "3. Term" it captures "3" and "Term"; rejects "3.5 percent" and "3) Term", which stay as text.
// Test: https://regex101.com/?flavor=javascript&regex=%5E%5Cs%2A%28%5Cd%7B1%2C6%7D%29%5C.%5Cs%2B%28.%2A%29%24&testString=3.%20Term%0A3.5%20percent%0A3%29%20Term
const NUMBER_RE = /^\s*(\d{1,6})\.\s+(.*)$/;
// A quote line. In "> Note" it captures "Note"; rejects "a > b".
// Test: https://regex101.com/?flavor=javascript&regex=%5E%5Cs%2A%3E%5Cs%3F%28.%2A%29%24&testString=%3E%20Note%0Aa%20%3E%20b
const QUOTE_RE = /^\s*>\s?(.*)$/;
// A line across the page. Matches "---" and "***"; rejects "--" and "____", which is a place to sign.
// Test: https://regex101.com/?flavor=javascript&regex=%5E%5Cs%2A%28-%7B3%2C%7D%7C%5C%2A%7B3%2C%7D%29%5Cs%2A%24&testString=---%0A%2A%2A%2A%0A--%0A____
const RULE_RE = /^\s*(-{3,}|\*{3,})\s*$/;
// A table row. Matches "| a | b |"; rejects "a | b".
// Test: https://regex101.com/?flavor=javascript&regex=%5E%5Cs%2A%5C%7C.%2A%5C%7C%5Cs%2A%24&testString=%7C%20a%20%7C%20b%20%7C%0Aa%20%7C%20b
const ROW_RE = /^\s*\|.*\|\s*$/;
// A table divider row. Matches "|---|:--:|"; rejects "| a |".
// Test: https://regex101.com/?flavor=javascript&regex=%5E%5Cs%2A%5C%7C%3F%5B%5Cs%3A-%5D%2B%5C%7C%5B%5Cs%7C%3A-%5D%2A%24&testString=%7C---%7C%3A--%3A%7C%0A%7C%20a%20%7C
const DIVIDER_RE = /^\s*\|?[\s:-]+\|[\s|:-]*$/;
// Bold, code and italic spans. "**Term** and *note*" splits into "**Term**", " and ", "*note*"; "a * b" and "snake_case_name" stay whole.
// Test: https://regex101.com/?flavor=javascript&flags=g&regex=%28%5C%2A%5C%2A%5B%5E%2A%5D%2B%5C%2A%5C%2A%7C%60%5B%5E%60%5D%2B%60%7C%5C%2A%5B%5E%2A%5Cs%5D%5B%5E%2A%5D%2A%5C%2A%7C%28%3F%3C%21%5BA-Za-z0-9%5D%29_%5B%5E_%5Cs%5D%5B%5E_%5D%2A_%28%3F%21%5BA-Za-z0-9%5D%29%29&testString=%2A%2ATerm%2A%2A%20and%20%2Anote%2A%20a%20%2A%20b%20snake_case_name
const SPAN_RE = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*|(?<![A-Za-z0-9])_[^_\s][^_]*_(?![A-Za-z0-9]))/g;
// Text with the spaces around it. In " the fee " it captures " ", "the fee" and " ".
// Test: https://regex101.com/?flavor=javascript&flags=s&regex=%5E%28%5Cs%2A%29%28.%2A%3F%29%28%5Cs%2A%29%24&testString=%20the%20fee%20
const PADDED_RE = /^(\s*)(.*?)(\s*)$/s;

/** The draft's first heading, or the thread's name when it has none. */
export function draftTitle(markdown: string, fallback: string): string {
  return (markdown.match(TITLE_RE)?.[1] ?? fallback).trim().slice(0, TITLE_CHARS);
}

/* ---------- Markdown to document ---------- */

const node = (type: string, content?: DocNode[], attrs?: Record<string, unknown>): DocNode => ({ type, ...(attrs && { attrs }), ...(content?.length && { content }) });
const markFor = (span: string): { type: string; width: number } | null => {
  if (span.length > 4 && span.startsWith("**") && span.endsWith("**")) return { type: "bold", width: 2 };
  if (span.length > 2 && span.startsWith("`") && span.endsWith("`")) return { type: "code", width: 1 };
  if (span.length > 2 && ["*", "_"].some((m) => span.startsWith(m) && span.endsWith(m))) return { type: "italic", width: 1 };
  return null;
};

function inline(text: string, marks: Mark[] = []): DocNode[] {
  return text
    .split(SPAN_RE)
    .filter(Boolean)
    .flatMap((part) => {
      const mark = markFor(part);
      if (!mark) return [{ type: "text", text: part, ...(marks.length && { marks }) }];
      const inner = part.slice(mark.width, -mark.width);
      const next = [...marks, { type: mark.type }];
      return mark.type === "code" ? [{ type: "text", text: inner, marks: next }] : inline(inner, next);
    });
}

const paragraph = (lines: string[]): DocNode => node("paragraph", lines.flatMap((l, i) => [...(i ? [node("hardBreak")] : []), ...inline(l.trim())]));
const cellsOf = (row: string): string[] => row.trim().slice(1, -1).split("|").map((c) => c.trim());

function table(rows: string[][]): DocNode {
  const width = Math.max(...rows.map((r) => r.length));
  const cell = (type: string) => (text = "") => node(type, [paragraph([text])]);
  return node("table", rows.map((r, i) => node("tableRow", Array.from({ length: width }, (_, c) => cell(i ? "tableCell" : "tableHeader")(r[c])))));
}

/** The next line that isn't blank. */
function skipBlank(lines: string[], from: number): number {
  let i = from;
  while (i < lines.length && !lines[i].trim()) i++;
  return i;
}

const startsBlock = (line: string) => [HEADING_RE, BULLET_RE, NUMBER_RE, QUOTE_RE, RULE_RE, ROW_RE].some((re) => re.test(line));

export function toDoc(markdown: string): DocNode {
  const lines = markdown.replaceAll("\r\n", "\n").split("\n");
  const out: DocNode[] = [];
  let i = skipBlank(lines, 0);

  const take = (re: RegExp): string[] => {
    const got: string[] = [];
    for (let m = re.exec(lines[i] ?? ""); m; m = re.exec(lines[++i] ?? "")) got.push(m[1]);
    return got;
  };
  const numbered = (): DocNode => {
    const start = Number(NUMBER_RE.exec(lines[i])![1]);
    const items: DocNode[] = [];
    // Items keep their numbers. A number out of order starts a new list, and a blank line between two items doesn't.
    for (let m = NUMBER_RE.exec(lines[i]); m && Number(m[1]) === start + items.length; m = NUMBER_RE.exec(lines[skipBlank(lines, i)] ?? "")) {
      items.push(node("listItem", [paragraph([m[2]])]));
      i = skipBlank(lines, i) + 1;
    }
    return node("orderedList", items, { start });
  };

  while (i < lines.length) {
    const line = lines[i];
    const heading = HEADING_RE.exec(line);
    if (heading) {
      out.push(node("heading", inline(heading[2].trim()), { level: heading[1].length }));
      i++;
    } else if (RULE_RE.test(line)) {
      out.push(node("horizontalRule"));
      i++;
    } else if (ROW_RE.test(line) && DIVIDER_RE.test(lines[i + 1] ?? "")) {
      const rows = [cellsOf(line)];
      for (i += 2; i < lines.length && ROW_RE.test(lines[i]); i++) rows.push(cellsOf(lines[i]));
      out.push(table(rows));
    } else if (BULLET_RE.test(line)) {
      out.push(node("bulletList", take(BULLET_RE).map((t) => node("listItem", [paragraph([t])]))));
    } else if (NUMBER_RE.test(line)) {
      out.push(numbered());
    } else if (QUOTE_RE.test(line)) {
      out.push(node("blockquote", [paragraph(take(QUOTE_RE))]));
    } else {
      const text = [line];
      for (i++; i < lines.length && lines[i].trim() && !startsBlock(lines[i]); i++) text.push(lines[i]);
      out.push(paragraph(text));
    }
    i = skipBlank(lines, i);
  }
  return node("doc", out.length ? out : [node("paragraph")]);
}

/* ---------- Document to Markdown ---------- */

const has = (n: DocNode | undefined, type: string) => !!n?.marks?.some((m) => m.type === type);
const WRAPS: [type: string, sign: string][] = [
  ["bold", "**"],
  ["italic", "_"],
  ["code", "`"],
];

/** Wrap runs of text that share a mark, so "**a _b_ c**" comes back as one bold span. Spaces stay outside the signs. */
function wrap(nodes: DocNode[], at = 0): string {
  if (at === WRAPS.length) return nodes.map((n) => n.text ?? "").join("");
  const [type, sign] = WRAPS[at];
  const runs: DocNode[][] = [];
  for (const n of nodes) {
    const last = runs.at(-1);
    if (last && has(last[0], type) === has(n, type)) last.push(n);
    else runs.push([n]);
  }
  return runs
    .map((run) => {
      const text = wrap(run, at + 1);
      if (!has(run[0], type)) return text;
      const [, before, inner, after] = PADDED_RE.exec(text)!;
      return inner ? `${before}${sign}${inner}${sign}${after}` : text;
    })
    .join("");
}

/** The lines of a block of text. A line break inside it starts a new one. */
function linesOf(block: DocNode): string[] {
  const lines: DocNode[][] = [[]];
  for (const n of block.content ?? []) {
    if (n.type === "hardBreak") lines.push([]);
    else if (n.type === "text") lines.at(-1)!.push(n);
  }
  return lines.map((l) => wrap(l).trim());
}

/** All the text in a node on one line, for headings, list items and table cells. */
function oneLine(n: DocNode): string {
  if (n.content?.some((c) => c.type !== "text" && c.type !== "hardBreak")) return n.content.map(oneLine).filter(Boolean).join(" ");
  return linesOf(n).filter(Boolean).join(" ");
}

function tableText(n: DocNode): string {
  // A bar inside a cell would split it in two, so it is written as a broken bar.
  const rows = (n.content ?? []).map((r) => `| ${(r.content ?? []).map((c) => oneLine(c).replaceAll("|", "¦")).join(" | ")} |`);
  const divider = `|${"---|".repeat(n.content?.[0]?.content?.length ?? 1)}`;
  return [rows[0], divider, ...rows.slice(1)].join("\n");
}

const BLOCKS: Record<string, (n: DocNode) => string> = {
  heading: (n) => `${"#".repeat(Number(n.attrs?.level ?? 1))} ${oneLine(n)}`,
  bulletList: (n) => (n.content ?? []).map((c) => `- ${oneLine(c)}`).join("\n"),
  orderedList: (n) => (n.content ?? []).map((c, i) => `${Number(n.attrs?.start ?? 1) + i}. ${oneLine(c)}`).join("\n"),
  blockquote: (n) => (n.content ?? []).flatMap(linesOf).map((l) => `> ${l}`).join("\n"),
  horizontalRule: () => "---",
  table: tableText,
  paragraph: (n) => linesOf(n).join("\n").trim(),
};

export function toMarkdown(doc: DocNode): string {
  return (doc.content ?? [])
    .filter((n) => n.type === "horizontalRule" || oneLine(n))
    .map((n) => (BLOCKS[n.type] ?? oneLine)(n))
    .join("\n\n");
}
