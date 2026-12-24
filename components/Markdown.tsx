import type { ReactNode } from "react";

// A small, safe Markdown renderer for AI answers. It builds React elements
// (never raw HTML), so model output cannot inject scripts.
// Supports: headings, paragraphs, bullet and numbered lists, tables,
// **bold**, *italic* / _italic_, `code`, and citations like [1].

type CiteRenderer = (n: number, key: string) => ReactNode;

export function Markdown({ text, cite }: { text: string; cite?: CiteRenderer }) {
  return <div className="prose">{renderBlocks(text, cite)}</div>;
}

function renderBlocks(text: string, cite?: CiteRenderer): ReactNode[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const out: ReactNode[] = [];
  let i = 0;
  let key = 0;
  const k = () => `b${key++}`;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      out.push(<h4 key={k()}>{inline(heading[2], cite)}</h4>);
      i++;
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])) {
      const header = splitRow(line);
      i += 2;
      const body: string[][] = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) body.push(splitRow(lines[i++]));
      out.push(
        <table key={k()}>
          <thead>
            <tr>{header.map((h, j) => <th key={j}>{inline(h, cite)}</th>)}</tr>
          </thead>
          <tbody>
            {body.map((r, ri) => (
              <tr key={ri}>{r.map((c, j) => <td key={j}>{inline(c, cite)}</td>)}</tr>
            ))}
          </tbody>
        </table>,
      );
      continue;
    }
    if (/^\s*[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*[-*•]\s+/, ""));
      out.push(<ul key={k()}>{items.map((t, j) => <li key={j}>{inline(t, cite)}</li>)}</ul>);
      continue;
    }
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      const start = Number.parseInt(line, 10);
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*\d+[.)]\s+/, ""));
      out.push(<ol key={k()} start={start}>{items.map((t, j) => <li key={j}>{inline(t, cite)}</li>)}</ol>);
      continue;
    }
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,6})\s+/.test(lines[i]) &&
      !/^\s*[-*•]\s+/.test(lines[i]) &&
      !/^\s*\d+[.)]\s+/.test(lines[i]) &&
      !/^\s*\|.*\|\s*$/.test(lines[i])
    ) {
      para.push(lines[i++]);
    }
    out.push(
      <p key={k()}>
        {para.map((l, j) => (
          <span key={j}>
            {j > 0 && <br />}
            {inline(l, cite)}
          </span>
        ))}
      </p>,
    );
  }
  return out;
}

function splitRow(line: string): string[] {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
}

const INLINE = /(\*\*[^*]+\*\*|`[^`]+`|\[\d{1,3}\]|\*[^*\s][^*]*\*|(?<![A-Za-z0-9])_[^_\s][^_]*_(?![A-Za-z0-9]))/g;

function inline(text: string, cite?: CiteRenderer): ReactNode[] {
  const parts = text.split(INLINE);
  return parts.map((part, idx) => {
    const key = `i${idx}`;
    if (!part) return null;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return <strong key={key}>{inline(part.slice(2, -2), cite)}</strong>;
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) return <code key={key}>{part.slice(1, -1)}</code>;
    const c = /^\[(\d{1,3})\]$/.exec(part);
    if (c) return cite ? cite(Number(c[1]), key) : <span key={key}>{part}</span>;
    if ((part.startsWith("*") && part.endsWith("*")) || (part.startsWith("_") && part.endsWith("_"))) {
      if (part.length > 2) return <em key={key}>{inline(part.slice(1, -1), cite)}</em>;
    }
    return <span key={key}>{part}</span>;
  });
}
