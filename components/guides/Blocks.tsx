import { Check, Minus } from "lucide-react";
import Image, { getImageProps } from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { pieces, type Block } from "@/lib/guide-text";
import { pictureOf, pictureSrc } from "@/lib/pictures";
import { CopyPrompt } from "./CopyPrompt";
import { QuickMatch } from "./QuickMatch";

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

/** What speaks for a tool and what speaks against it, side by side. */
const Weigh = ({ pros, cons }: { pros: string[]; cons: string[] }) => (
  <div className="b-weigh">
    <div><b>Pros</b><ul>{pros.map((t) => <li key={t}><Check size={18} aria-hidden /><span><Text of={t} /></span></li>)}</ul></div>
    <div><b>Cons</b><ul>{cons.map((t) => <li key={t}><Minus size={18} aria-hidden /><span><Text of={t} /></span></li>)}</ul></div>
  </div>
);

const PICTURE = { width: 1728, height: 1080 };

/** A small picture stays small, so its words are the size they were on the page. A tap opens it in full. */
function Shot({ name, caption }: { name: string; caption: string }) {
  const { w, h, alt, source, phone } = pictureOf(name);
  const src = pictureSrc(name);
  const wide = <Image src={src} alt={alt} width={w} height={h} sizes={`(max-width: 1020px) 100vw, ${Math.min(Math.round(w / 2), 864)}px`} />;
  const small = phone && getImageProps({ src: pictureSrc(`${name}-phone`), alt: "", width: phone.w, height: phone.h, sizes: "100vw" }).props;
  return (
    <figure className="b-picture b-shot" style={{ maxWidth: Math.max(w / 2, 480) }}>
      <a href={src} target="_blank" rel="noopener">{small ? <picture><source media="(max-width: 600px)" srcSet={small.srcSet} sizes={small.sizes} width={small.width} height={small.height} />{wide}</picture> : wide}</a>
      <figcaption><Text of={caption} />{source && <> Source: <a href={source.url} rel="noopener">{source.label}</a>.</>}</figcaption>
    </figure>
  );
}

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
      case "weigh": return <Weigh key={i} {...b} />;
      case "picture": return <figure key={i} className="b-picture"><Image src={b.src} alt="" {...PICTURE} sizes="(max-width: 1020px) 100vw, 864px" /><figcaption>{b.alt}</figcaption></figure>;
      case "shot": return <Shot key={i} {...b} />;
      case "match": return <QuickMatch key={i} questions={b.questions} />;
      case "demo": return demo ? <div key={i} className="g-wide g-demo">{demo}</div> : null;
    }
  });
}
