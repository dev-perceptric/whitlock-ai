import { findAll, findQuoteIn, findWhole, type Range } from "./pdf-find";
import type { Block } from "./word-text";

// Finding words in the reading view. A quote can include clause numbers or leave them out, and both are found.

/** Part of one block's text to mark. */
export type Mark = { block: number; start: number; end: number };
export type QuoteHit = { marks: Mark[]; whole: boolean };

type Item = { text: string; block: number; label: boolean };

const itemsOf = (blocks: Block[], from: number, labels: boolean): Item[] =>
  blocks.flatMap((b, k) => [...(labels && b.label ? [{ text: b.label, block: from + k, label: true }] : []), { text: b.text, block: from + k, label: false }]);

const marksOf = (items: Item[], ranges: Range[]): Mark[] => ranges.filter((r) => !items[r.item].label).map((r) => ({ block: items[r.item].block, start: r.start, end: r.end }));

type Group = { page: number; from: number; blocks: Block[] };
/** The blocks of each page, in order. */
function byPage(blocks: Block[]): Group[] {
  return blocks.reduce<Group[]>((out, b, k) => {
    const last = out.at(-1);
    if (last?.page === b.page) last.blocks.push(b);
    else out.push({ page: b.page, from: k, blocks: [b] });
    return out;
  }, []);
}

/** Every place these words appear. */
export function findWords(blocks: Block[], words: string): Mark[][] {
  return byPage(blocks).flatMap((g) => {
    const items = itemsOf(g.blocks, g.from, true);
    return findAll(items.map((x) => x.text), words).map((r) => marksOf(items, r));
  }).filter((m) => m.length);
}

/** The place of a quote: the cited page first, then the others, then across two pages. Its start alone is the last resort. */
export function findQuote(blocks: Block[], quote: string, page: number | null): QuoteHit | null {
  if (!quote.trim()) return null;
  const pages = byPage(blocks);
  const order = [...pages.filter((g) => g.page === page), ...pages.filter((g) => g.page !== page)];
  const pairs = pages.slice(0, -1).map((g, k) => ({ ...g, blocks: [...g.blocks, ...pages[k + 1].blocks] }));
  const tries = [
    { look: findWhole, labels: true, groups: order, whole: true },
    { look: findWhole, labels: false, groups: order, whole: true },
    { look: findWhole, labels: true, groups: pairs, whole: true },
    { look: findQuoteIn, labels: true, groups: order, whole: false },
    { look: findQuoteIn, labels: false, groups: order, whole: false },
  ];
  for (const { look, labels, groups, whole } of tries) {
    for (const g of groups) {
      const items = itemsOf(g.blocks, g.from, labels);
      const ranges = look(items.map((x) => x.text), quote);
      const marks = ranges && marksOf(items, ranges);
      if (marks?.length) return { marks, whole };
    }
  }
  return null;
}

/** A quote without the clause numbers in it, for pages where those are drawn and not written. */
export function bareQuote(blocks: Block[], quote: string): string {
  const hit = findQuote(blocks, quote, null);
  return hit?.whole ? hit.marks.map((m) => blocks[m.block].text.slice(m.start, m.end)).join(" ") : quote;
}
