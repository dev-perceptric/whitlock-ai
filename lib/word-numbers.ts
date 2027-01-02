// Word doesn't store the numbers of automatic lists. It counts them each time it opens the file.
// This does the same count, so "3.2" here is the 3.2 a person sees in Word.

type Level = { start: number; format: string; text: string; style: string; restart: number | null; legal: boolean };
type List = { abstract: string; levels: Map<number, Level>; restarts: Map<number, number> };
type Place = { num?: string; level?: number };
type Style = Place & { based: string; outline?: number; name: string; bold?: boolean };

const ELEMENT = 1;
const LEVELS = 9;
const LETTERS = 26;
const BODY_LEVEL = 9;
const MAX_STYLE_DEPTH = 20;
const OFF = new Set(["0", "false", "off"]);

const kids = (el: Node | null | undefined): Element[] => (el ? Array.from({ length: el.childNodes.length }, (_, i) => el.childNodes[i]).filter((n): n is Element => n.nodeType === ELEMENT) : []);
export const childOf = (el: Element | null | undefined, name: string): Element | undefined => kids(el).find((k) => k.localName === name);
const attr = (el: Element | undefined, name: string): string | undefined => (el ? Array.from({ length: el.attributes.length }, (_, i) => el.attributes[i]).find((a) => a.localName === name)?.value : undefined);
export const valOf = (el: Element | undefined) => attr(el, "val");
const int = (s: string | undefined): number | undefined => (s !== undefined && Number.isInteger(Number(s)) ? Number(s) : undefined);
export const isOn = (el: Element | undefined): boolean | undefined => (el ? !OFF.has(valOf(el) ?? "1") : undefined);

const ROMAN: [number, string][] = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
const roman = (n: number): string => ROMAN.reduce<{ left: number; out: string }>(({ left, out }, [v, s]) => ({ left: left % v, out: out + s.repeat(Math.floor(left / v)) }), { left: n, out: "" }).out;
const letter = (n: number): string => (n > 0 ? String.fromCharCode("A".charCodeAt(0) + ((n - 1) % LETTERS)).repeat(Math.floor((n - 1) / LETTERS) + 1) : "");
const ordinal = (n: number): string => {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
};
const ONES = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const ORDINAL_WORD: Record<string, string> = { One: "First", Two: "Second", Three: "Third", Five: "Fifth", Eight: "Eighth", Nine: "Ninth", Twelve: "Twelfth" };
const inWords = (n: number): string => (n < 20 ? ONES[n] : n < 100 ? [TENS[Math.floor(n / 10)], n % 10 ? ONES[n % 10].toLowerCase() : ""].filter(Boolean).join("-") : String(n));
const ordinalWords = (n: number): string => {
  const words = inWords(n).split("-");
  const last = capital(words.pop() ?? "");
  const end = ORDINAL_WORD[last] ?? (last.endsWith("y") ? `${last.slice(0, -1)}ieth` : `${last}th`);
  return words.length ? `${words.join("-")}-${end.toLowerCase()}` : end;
};
const capital = (s: string) => s.slice(0, 1).toUpperCase() + s.slice(1);

const SHOW: Record<string, (n: number) => string> = {
  upperRoman: roman,
  lowerRoman: (n) => roman(n).toLowerCase(),
  upperLetter: letter,
  lowerLetter: (n) => letter(n).toLowerCase(),
  decimalZero: (n) => String(n).padStart(2, "0"),
  ordinal,
  cardinalText: inWords,
  ordinalText: ordinalWords,
  none: () => "",
};
const show = (n: number, format: string) => (SHOW[format] ?? String)(n);

function levelOf(el: Element): Level {
  return {
    start: int(valOf(childOf(el, "start"))) ?? 0,
    format: valOf(childOf(el, "numFmt")) ?? "decimal",
    text: valOf(childOf(el, "lvlText")) ?? "",
    style: valOf(childOf(el, "pStyle")) ?? "",
    restart: int(valOf(childOf(el, "lvlRestart"))) ?? null,
    legal: isOn(childOf(el, "isLgl")) ?? false,
  };
}

const levelsIn = (el: Element | undefined) => new Map(kids(el).filter((k) => k.localName === "lvl").map((l) => [int(attr(l, "ilvl")) ?? 0, levelOf(l)] as const));

/** Counts the lists of one Word file, paragraph by paragraph. */
export class WordNumbers {
  private styles = new Map<string, Style>();
  private lists = new Map<string, List>();
  private counts = new Map<string, (number | undefined)[]>();
  private started = new Set<string>();
  private normal = "";

  constructor(numbering: Document | null, styles: Document | null) {
    kids(styles?.documentElement).filter((k) => k.localName === "style").forEach((s) => {
      const pPr = childOf(s, "pPr");
      const id = attr(s, "styleId") ?? "";
      this.styles.set(id, { ...placeIn(pPr), based: valOf(childOf(s, "basedOn")) ?? "", outline: int(valOf(childOf(pPr, "outlineLvl"))), name: (valOf(childOf(s, "name")) ?? "").toLowerCase(), bold: isOn(childOf(childOf(s, "rPr"), "b")) });
      if (attr(s, "type") === "paragraph" && !OFF.has(attr(s, "default") ?? "0")) this.normal = id;
    });
    const root = kids(numbering?.documentElement);
    const abstracts = new Map(root.filter((k) => k.localName === "abstractNum").map((a) => [attr(a, "abstractNumId") ?? "", a] as const));
    const nums = new Map(root.filter((k) => k.localName === "num").map((n) => [attr(n, "numId") ?? "", n] as const));
    const base = (num: Element | undefined, depth = 0): string => {
      const id = valOf(childOf(num, "abstractNumId")) ?? "";
      // A list can point at a list style, which points at the real list.
      const link = valOf(childOf(abstracts.get(id), "numStyleLink"));
      const to = link ? this.styles.get(link)?.num : undefined;
      return to && depth < MAX_STYLE_DEPTH ? base(nums.get(to), depth + 1) : id;
    };
    nums.forEach((num, id) => {
      const abstract = base(num);
      const changes = kids(num).filter((k) => k.localName === "lvlOverride");
      const own = changes.flatMap((o) => [...levelsIn(o)]);
      const restarts = changes.flatMap((o): [number, number][] => {
        const at = int(valOf(childOf(o, "startOverride")));
        return at === undefined ? [] : [[int(attr(o, "ilvl")) ?? 0, at]];
      });
      this.lists.set(id, { abstract, levels: new Map([...levelsIn(abstracts.get(abstract)), ...own]), restarts: new Map(restarts) });
    });
  }

  /** The style and the ones it is based on, closest first. */
  private chain(id: string, seen: string[] = []): Style[] {
    const s = this.styles.get(id);
    return s && !seen.includes(id) && seen.length < MAX_STYLE_DEPTH ? [s, ...this.chain(s.based, [...seen, id])] : [];
  }

  private stylesOf(p: Element): { id: string; chain: Style[] } {
    const id = valOf(childOf(childOf(p, "pPr"), "pStyle")) ?? this.normal;
    return { id, chain: this.chain(id) };
  }

  /** How deep a heading is, from 1, or 0 when the paragraph's style is not a heading. */
  headingLevel(p: Element): number {
    const { chain } = this.stylesOf(p);
    const own = int(valOf(childOf(childOf(p, "pPr"), "outlineLvl"))) ?? chain.find((s) => s.outline !== undefined)?.outline;
    if (own !== undefined) return own < BODY_LEVEL ? own + 1 : 0;
    const name = chain.map((s) => s.name).find((n) => n.startsWith("heading ") || n === "title") ?? "";
    return name === "title" ? 1 : (int(name.slice("heading ".length)) ?? 0);
  }

  isBold(p: Element): boolean {
    return this.stylesOf(p).chain.find((s) => s.bold !== undefined)?.bold ?? false;
  }

  /** Count this paragraph, and return the number Word shows before it, or "". */
  next(p: Element): string {
    const own = placeIn(childOf(p, "pPr"));
    const { id, chain } = this.stylesOf(p);
    const styled = chain.find((s) => s.num !== undefined);
    const num = own.num ?? styled?.num;
    const list = num ? this.lists.get(num) : undefined;
    if (!num || !list) return "";
    const linked = own.num === undefined ? [...list.levels].find(([, l]) => l.style && l.style === id)?.[0] : undefined;
    const at = Math.min(LEVELS - 1, own.level ?? linked ?? styled?.level ?? 0);
    const level = list.levels.get(at);
    if (!level) return "";
    const counts = this.counts.get(list.abstract) ?? [];
    this.counts.set(list.abstract, counts);
    const first = !this.started.has(`${num}:${at}`);
    this.started.add(`${num}:${at}`);
    const restart = first ? list.restarts.get(at) : undefined;
    counts[at] = restart ?? (counts[at] === undefined ? level.start : counts[at] + 1);
    list.levels.forEach((l, deeper) => {
      // A level starts again after any higher one, unless the file says which one, or never.
      if (deeper > at && (l.restart === null || at < l.restart)) counts[deeper] = undefined;
    });
    if (level.format === "bullet") return "";
    return Array.from({ length: LEVELS }).reduce<string>((text, _, i) => {
      const from = list.levels.get(i);
      return text.replaceAll(`%${i + 1}`, from ? show(counts[i] ?? from.start, level.legal && i !== at ? "decimal" : from.format) : "");
    }, level.text).trim();
  }
}

function placeIn(pPr: Element | undefined): Place {
  const numPr = childOf(pPr, "numPr");
  return { num: valOf(childOf(numPr, "numId")), level: int(valOf(childOf(numPr, "ilvl"))) };
}
