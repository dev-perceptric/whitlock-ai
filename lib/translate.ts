import "server-only";
import JSZip from "jszip";
import { z } from "zod";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { groundRules, aiMode, checkStop, claude, FALLBACK_BETA, friendly, MODEL } from "./ai";
import { LANGUAGES, type Language } from "./languages";
import { decode, esc, PARA_RE, WT_RE } from "./redline";
import { guardUsage, trackUsage } from "./usage";

// Translate a Word file, a document's text or a short passage into another language.
// Word files keep their layout: each paragraph keeps its style (headings), numbering and
// the formatting of its first run; only the words change.

// A Word part with text. Matches "word/header1.xml" and "word/document.xml"; rejects "word/styles.xml".
// https://regex101.com/?regex=%5Eword%5C%2F(document%7Cheader%5Cd*%7Cfooter%5Cd*%7Cfootnotes%7Cendnotes)%5C.xml%24&testString=word%2Fheader1.xml
const TEXT_PART_RE = /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/;
// The opening of a w:t element, with or without attributes. Matches `<w:t>` and `<w:t xml:space="preserve">`; rejects `<w:tab/>`.
// https://regex101.com/?regex=%3Cw%3At(%3F%3A%5Cs%5B%5E%3E%5D*)%3F%3E&testString=%3Cw%3At%20xml%3Aspace%3D%22preserve%22%3E
const WT_OPEN_RE = /<w:t(?:\s[^>]*)?>/;
// A word in any alphabet. Matches "Résiliation" and "jours"; rejects "30" and " ".
// https://regex101.com/?regex=(%5Cp%7BL%7D%2B)&flags=u&testString=R%C3%A9siliation%2030%20jours
const WORD_RE = /(\p{L}+)/u;

const BATCH_CHARS = 12_000;
const BATCH_PARAS = 120;
const MAX_TOKENS = 32_000;
const PASSAGE_MAX = 20_000;
/** split() with a capture group puts the captured words at odd positions. */
const SPLIT_STEP = 2;

// ---------------------------------------------------------------------------
// Translating a list of texts
// ---------------------------------------------------------------------------

const Out = z.object({ translations: z.array(z.string()).describe("One translation per input text, in the same order.") });

async function claudeBatch(texts: string[], to: Language): Promise<string[]> {
  try {
    await guardUsage();
    const stream = claude().beta.messages.stream({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      output_config: { effort: "low", format: betaZodOutputFormat(Out) },
      system: `${groundRules()} You translate legal documents into ${LANGUAGES[to]}. Translate each text on its own, keeping its meaning exact, its defined terms consistent and its numbering (such as "1.2" or "(a)") as it is. Return the text unchanged when it is already in ${LANGUAGES[to]} or has no words to translate. Return exactly one translation per input text.`,
      messages: [{ role: "user", content: JSON.stringify({ texts }) }],
    });
    const res = await stream.finalMessage();
    await trackUsage(res.usage);
    checkStop(res.stop_reason);
    const out = res.parsed_output?.translations ?? [];
    if (out.length !== texts.length) throw new Error("The translation came back incomplete. Try again.");
    return out;
  } catch (err) {
    friendly(err);
  }
}

/** A few French legal words, for demo mode only (no AI key). */
const DEMO_PHRASES: [string, string][] = [
  ["Contrat de prestation de services", "Services Agreement"],
  ["Loi applicable", "Governing law"],
  ["droit français", "French law"],
  ["le présent contrat", "this agreement"],
  ["Le présent contrat", "This agreement"],
  ["Le Prestataire", "The Provider"],
  ["le Prestataire", "the Provider"],
  ["Entre les soussignés", "Between the undersigned"],
];
const DEMO_WORDS: Record<string, string> = {
  article: "article", contrat: "agreement", définitions: "definitions", objet: "purpose", durée: "term", prix: "price", paiement: "payment",
  résiliation: "termination", responsabilité: "liability", client: "client", doit: "must", jours: "days", mois: "months", ans: "years", et: "and",
  de: "of", la: "the", le: "the", les: "the", des: "of the", du: "of the", est: "is", sera: "will be", pour: "for", une: "a", un: "a", dans: "within",
  par: "by", à: "to", en: "in", payer: "pay", paye: "pays", factures: "invoices", facture: "invoice", chaque: "each", renouvelé: "renewed",
  automatiquement: "automatically", partie: "party", parties: "parties", préavis: "notice", trente: "thirty", soixante: "sixty", régi: "governed",
  services: "services", prestations: "services", fournit: "provides", fournir: "provide", au: "to the", aux: "to the", ne: "", pas: "not",
  peut: "may", être: "be", montant: "amount", total: "total", frais: "fees", payés: "paid", sous: "under", avec: "with", sans: "without",
};

function demoWord(w: string): string {
  const t = DEMO_WORDS[w.toLowerCase()];
  if (t === undefined) return w;
  return w[0] === w[0].toUpperCase() && t ? t[0].toUpperCase() + t.slice(1) : t;
}

/** Demo translation: a small French to English glossary, so the flow can be tried without an AI key. */
export function demoTranslate(text: string, to: Language): string {
  if (to !== "en") return text;
  const phrased = DEMO_PHRASES.reduce((s, [fr, en]) => s.split(fr).join(en), text);
  return phrased.split(WORD_RE).map((part, i) => (i % SPLIT_STEP ? demoWord(part) : part)).join("");
}

/** Split texts into batches small enough for one request. */
function batches(texts: string[]): string[][] {
  return texts.reduce<string[][]>((out, t) => {
    const last = out[out.length - 1];
    const size = last ? last.reduce((n, x) => n + x.length, 0) : 0;
    if (last && last.length < BATCH_PARAS && size + t.length <= BATCH_CHARS) {
      last.push(t);
      return out;
    }
    return [...out, [t]];
  }, []);
}

/** Translate each text. Blank texts stay blank. Returns one translation per text, in order. */
export async function translateTexts(texts: string[], to: Language): Promise<string[]> {
  const todo = [...new Set(texts.filter((t) => t.trim()))];
  if (!todo.length) return texts;
  const done = await batches(todo).reduce<Promise<string[]>>(async (prev, batch) => {
    const acc = await prev;
    const out = aiMode() === "demo" ? batch.map((t) => demoTranslate(t, to)) : await claudeBatch(batch, to);
    return [...acc, ...out];
  }, Promise.resolve([]));
  const map = new Map(todo.map((t, i) => [t, done[i]]));
  return texts.map((t) => map.get(t) ?? t);
}

/** Translate a short passage, such as a quote from a source or a message in a thread. */
export async function translatePassage(text: string, to: Language): Promise<string> {
  const [out] = await translateTexts([text.slice(0, PASSAGE_MAX)], to);
  return out;
}

// ---------------------------------------------------------------------------
// Word files
// ---------------------------------------------------------------------------

/** The text of a paragraph's w:t elements, in order. */
function paraText(paraXml: string): string {
  return Array.from(paraXml.matchAll(WT_RE), (m) => decode(m[1])).join("");
}

/** The first w:t must keep leading and trailing spaces. */
function keepSpaces(open: string): string {
  return open.includes("xml:space") ? open : `<w:t xml:space="preserve">`;
}

/** Put the translation in the paragraph's first w:t and empty the rest, so styles and numbering stay. */
function replaceParaText(paraXml: string, text: string): string {
  return Array.from(paraXml.matchAll(WT_RE)).reduce(
    (acc, m, i) => {
      const open = WT_OPEN_RE.exec(m[0])?.[0] ?? "<w:t>";
      const tag = i ? open : keepSpaces(open);
      const body = i ? "" : esc(text);
      const start = (m.index ?? 0) + acc.shift;
      const next = `${tag}${body}</w:t>`;
      return { xml: acc.xml.slice(0, start) + next + acc.xml.slice(start + m[0].length), shift: acc.shift + next.length - m[0].length };
    },
    { xml: paraXml, shift: 0 },
  ).xml;
}

async function translatePart(xml: string, to: Language): Promise<string> {
  const paras = Array.from(xml.matchAll(PARA_RE), (m) => m[0]);
  const texts = paras.map(paraText);
  const out = await translateTexts(texts, to);
  const changed = new Map(paras.map((p, i) => [p, texts[i].trim() && out[i] !== texts[i] ? replaceParaText(p, out[i]) : p]));
  return xml.replace(PARA_RE, (p) => changed.get(p) ?? p);
}

/** Translate a Word file, keeping headings, numbering, tables, headers and footers. */
export async function translateDocx(data: Buffer, to: Language): Promise<Buffer> {
  const zip = await JSZip.loadAsync(data);
  const parts = Object.keys(zip.files).filter((n) => TEXT_PART_RE.test(n));
  if (!parts.includes("word/document.xml")) throw new Error("This Word file has no document body.");
  await parts.reduce<Promise<void>>(async (prev, name) => {
    await prev;
    const xml = (await zip.file(name)?.async("string")) ?? "";
    zip.file(name, await translatePart(xml, to));
  }, Promise.resolve());
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

/** The name for a translated copy: "Contrat.docx" in English is "Contrat (English).docx". */
export function translatedName(filename: string, to: Language): string {
  const dot = filename.lastIndexOf(".");
  const base = dot > 0 ? filename.slice(0, dot) : filename;
  return `${base} (${LANGUAGES[to]}).docx`;
}
