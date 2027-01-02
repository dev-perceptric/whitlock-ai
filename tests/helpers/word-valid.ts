import assert from "node:assert/strict";
import { DOMParser } from "@xmldom/xmldom";
import JSZip from "jszip";

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
export const xmlOf = async (file: Buffer) => (await (await JSZip.loadAsync(file)).file("word/document.xml")?.async("string")) ?? "";
const kids = (el: Element) => Array.from({ length: el.childNodes.length }, (_, i) => el.childNodes[i]).filter((n): n is Element => n.nodeType === 1);

/** The rules Word is strict about. Anything that breaks one makes Word say the file is damaged. */
export async function assertValid(file: Buffer): Promise<void> {
  const problems: string[] = [];
  const doc = new DOMParser({ errorHandler: (level, msg) => problems.push(`${level}: ${msg}`) }).parseFromString(await xmlOf(file), "text/xml") as unknown as Document;
  const ids: string[] = [];
  const walk = (el: Element, up: string[]): void => {
    const name = el.localName ?? "";
    const own = up.slice(up.lastIndexOf("txbxContent") + 1);
    if (name === "p" && own.includes("p")) problems.push("a paragraph inside a paragraph");
    if (name === "ins" && own.some((u) => u === "ins" || u === "moveTo")) problems.push("an insertion inside an insertion");
    if (name === "del" && own.includes("del")) problems.push("a deletion inside a deletion");
    if (name === "t" && own.includes("del")) problems.push("live text inside a deletion");
    if (name === "delText" && !own.includes("del")) problems.push("deleted text outside a deletion");
    if (name === "r" && own.includes("r")) problems.push("a run inside a run");
    if (name.startsWith("comment") && up.includes("txbxContent")) problems.push("a comment inside a text box");
    if (name === "rPr" && own[own.length - 1] === "r" && kids(el.parentNode as Element)[0] !== el) problems.push("formatting after the text");
    if (name === "pPr" && kids(el.parentNode as Element)[0] !== el) problems.push("paragraph settings after the text");
    if ((name === "ins" || name === "del") && !up.includes("Fallback") && up[up.length - 1] !== "rPr") ids.push(el.getAttribute("w:id") ?? "");
    kids(el).forEach((k) => walk(k, [...up, name]));
  };
  walk(doc.documentElement, []);
  if (new Set(ids).size !== ids.length) problems.push("two changes with one id");
  const count = (name: string) => doc.getElementsByTagNameNS(W, name).length;
  if (count("commentRangeStart") !== count("commentRangeEnd") || count("commentRangeEnd") !== count("commentReference")) problems.push("a comment with no start or end");
  assert.deepEqual(problems, []);
}
