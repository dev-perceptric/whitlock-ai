import Link from "next/link";
import type { ReactNode } from "react";
import { pieces, type Block } from "@/lib/guide-text";
import { CopyPrompt } from "./CopyPrompt";

function Text({ of }: { of: string }) {
  return pieces(of).map((p, i) => {
    if (p.bold) return <b key={i}>{p.text}</b>;
    if (!p.href) return p.text;
    return p.href.startsWith("/") ? <Link key={i} href={p.href}>{p.text}</Link> : <a key={i} href={p.href} rel="noopener">{p.text}</a>;
  });
}

/** On a phone each row becomes a card. With two columns the second needs no label. */
function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  const label = (i: number) => (head.length > 2 ? head[i] : undefined);
  return (
    <table className={head.length > 3 ? "s-table g-table g-wide" : "s-table g-table"}>
      <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.join()}>
            <th scope="row"><Text of={r[0]} /></th>
            {r.slice(1).map((c, i) => <td key={head[i + 1]} data-label={label(i + 1)}><Text of={c} /></td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const items = (list: string[]) => list.map((t) => <li key={t}><Text of={t} /></li>);

/** The text of a guide. `demo` goes where the text says [demo]. */
export function Blocks({ blocks, demo }: { blocks: Block[]; demo?: ReactNode }) {
  return blocks.map((b, i) => {
    switch (b.kind) {
      case "h3": return <h3 key={i}>{b.text}</h3>;
      case "p": return <p key={i}><Text of={b.text} /></p>;
      case "ul": return <ul key={i}>{items(b.items)}</ul>;
      case "ol": return <ol key={i}>{items(b.items)}</ol>;
      case "table": return <Table key={i} head={b.head} rows={b.rows} />;
      case "quote": return <div key={i} className="g-note"><Blocks blocks={b.blocks} /></div>;
      case "prompt": return <CopyPrompt key={i} text={b.text} />;
      case "demo": return demo ? <div key={i} className="g-wide g-demo">{demo}</div> : null;
    }
  });
}
