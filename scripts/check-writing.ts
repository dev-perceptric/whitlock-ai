// Checks articles against the rules in .claude/skills/writing-voice that code can see.
//   npx tsx scripts/check-writing.ts [file ...]     with no file, every article in content/guides
import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { pathToFileURL } from "node:url";
import { pieces, readGuide, type Block } from "../lib/guide-text";

/** "fix" breaks a rule. "look" needs a person's judgment. */
export type Found = { level: "fix" | "look"; why: string; text: string };

const GUIDES = "content/guides";
const MAX_SENTENCE = 35;
const MAX_SENTENCES = 3;
const MAX_PARAGRAPH = 75;
const MAX_WITHOUT_LIST = 300;
const MAX_QUESTIONS = 4;
const SAME_START = 3;

const WORDS =
  /\b(delv\w+|seamless\w*|robust|unlock\w*|unleash\w*|empower\w*|streamlin\w*|supercharg\w*|game[- ]chang\w*|cutting[- ]edge|world[- ]class|best[- ]in[- ]class|revolution\w*|transformative|holistic|landscape|ecosystem|journey|tapestry|testament|pivotal|crucial|myriad|plethora|elevat(?:e|es|ing)|harness\w*|showcas\w*|effortless\w*|powerful|furthermore|moreover|additionally|utiliz\w*|obviously|simply|quietly)\b/i;
const PHRASES =
  /\b(in today['’]s|in an era|now more than ever|dive in(?:to)?|worth noting|important to note|needless to say|in conclusion|to summarize(?=,)|in summary|at the end of the day|at its core|serves as|stands as|acts as|in order to|due to the fact|plays an? (?:key|vital|critical|important) role|here is the thing|pain points?|peace of mind|heavy lifting|save time)\b/i;
const SHORT_FORM = /\b(?:\w+n['’]t|\w+['’](?:re|ve|ll|d)|(?:it|that|there|what|who|here|let|he|she)['’]s|I['’]m)\b/i;
const CONTRAST = [/\bnot (?:just|only|merely|simply)\b[^.?!]{1,80}\bbut\b/i, /\b(?:is|are|it is) not [^.?!,;]{1,60}[,;] (?:it|they|but)\b/i, /, not (?!to\b)[^,.?!;]{1,60}[.?!]$/i];
// A range of pages and lines, such as 12:4–19, keeps its dash.
const DASH = /—|(?<!\d)–|–(?!\d)|\s-\s/;
const REVEAL = /^(?:the (?:result|answer|catch|secret|takeaway|bottom line)\?|that is it\.|simple\.)/i;
// "leverage" is also a finance term, and the rest are claims that need proof.
const JUDGE =
  /\b(HIPAA|encrypt\w*|we tested|guarantee[sd]?|most accurate|leading|leverag\w*|hallucinat\w*|compliant|certified|always|never|every (?:firm|lawyer|tool)|save[sd]? (?:hours|days)|\d+% (?:faster|less|more))\b/;
const VAGUE = /^(?:overview|introduction|benefits|features|final thoughts|the bottom line|wrapping up|summary|key takeaways|how we chose\b.*|why people\b.*|our methodology)$/i;

// A full stop inside these does not end a sentence.
const SHORT = /\b(?:Inc|Corp|Co|Ltd|No|Nos|v|vs|U\.S|Fed|R|Civ|P|Evid|App|Am|Sec|Ex|e\.g|i\.e|Mr|Ms|Dr|St|Jr)\./g;
const HELD = "\u0000";
const sentences = (text: string) =>
  text
    .replace(SHORT, (m) => m.replaceAll(".", HELD))
    .split(/(?<=[.?!]["”’)]?)\s+/)
    .map((s) => s.replaceAll(HELD, "."))
    .filter(Boolean);
const plain = (text: string) => pieces(text).map((p) => p.text).join("");
/** The text without quoted words, which may be from a contract or a witness. */
const own = (text: string) => plain(text).replace(/“[^”]*”|"[^"]*"/g, "“”");
const count = (text: string) => plain(text).split(/\s+/).filter(Boolean).length;

function checkSentence(raw: string): Found[] {
  const text = own(raw);
  const hit = (level: Found["level"], why: string): Found => ({ level, why, text: plain(raw) });
  const word = text.match(WORDS) ?? text.match(PHRASES);
  return [
    ...(DASH.test(text) ? [hit("fix", "a dash")] : []),
    ...(/!/.test(text) ? [hit("fix", "an exclamation mark")] : []),
    ...(/\p{Extended_Pictographic}/u.test(text) ? [hit("fix", "an emoji")] : []),
    ...(SHORT_FORM.test(text) ? [hit("fix", `a contraction, "${text.match(SHORT_FORM)?.[0]}"`)] : []),
    ...(word ? [hit("fix", `"${word[0]}"`)] : []),
    ...(CONTRAST.some((c) => c.test(text)) ? [hit("fix", "a contrast used for effect")] : []),
    ...(REVEAL.test(text) ? [hit("fix", "a setup or reveal")] : []),
    ...(count(raw) > MAX_SENTENCE ? [hit("look", `${count(raw)} words in one sentence`)] : []),
    ...(JUDGE.test(text) ? [hit("look", `"${text.match(JUDGE)?.[0]}" needs proof or a reason`)] : []),
  ];
}

function checkBlock(b: Block): Found[] {
  if (b.kind === "quote") return b.blocks.flatMap(checkBlock);
  if (b.kind === "weigh") return [...b.pros, ...b.cons].flatMap((t) => sentences(t).flatMap(checkSentence));
  if (b.kind === "ul" || b.kind === "ol") return b.items.flatMap((t) => sentences(t).flatMap(checkSentence));
  if (b.kind === "table") return b.rows.flat().flatMap(checkSentence);
  if (b.kind !== "p") return [];
  const all = sentences(b.text);
  const long = all.length > MAX_SENTENCES || count(b.text) > MAX_PARAGRAPH;
  return [...(long ? [{ level: "look" as const, why: `a long paragraph, ${all.length} sentences and ${count(b.text)} words`, text: plain(b.text) }] : []), ...all.flatMap(checkSentence)];
}

/** Long stretches of a section with no list, table, step or example to rest on. */
function checkStretch(title: string, blocks: Block[]): Found[] {
  let since = 0;
  let most = 0;
  blocks.forEach((b) => {
    since = b.kind === "p" ? since + count(b.text) : 0;
    most = Math.max(most, since);
  });
  return most > MAX_WITHOUT_LIST ? [{ level: "look", why: `${most} words without a list, table or subheading`, text: title }] : [];
}

const same = (text: string) => text.toLowerCase().replace(/[^a-z0-9 ]/g, "").trim();

/** Everything the rules find in one article. `title` is its search title, when it has one. */
export function checkWriting(text: string, title = ""): Found[] {
  const { intro, sections, faq } = readGuide(text);
  const parts = sections.filter((s) => s.id !== "sources");
  const heads = parts.flatMap((s) => [s.title, ...s.blocks.flatMap((b) => (b.kind === "h3" ? [b.text] : []))]);
  const asked = heads.filter((h) => h.endsWith("?"));
  const entries = parts.filter((s) => s.blocks.some((b) => b.kind === "p" && /^\*\*(?:Price|Pricing)/.test(b.text)));
  const promised = Number(title.match(/\b(\d{1,2}) (?:[A-Z]\w* )*(?:Best|Tools|Alternatives|Legal|AI)\b/)?.[1] ?? 0);
  const opens = entries.flatMap((s) => {
    const first = s.blocks.find((b) => b.kind === "p" && !b.text.startsWith("**"));
    return first?.kind === "p" && /^[\w+.& ]{1,40} (?:is|are) an? /.test(first.text) ? [s.title] : [];
  });
  return [
    ...intro.flatMap(checkBlock),
    ...parts.flatMap((s) => [...checkStretch(s.title, s.blocks), ...s.blocks.flatMap(checkBlock)]),
    ...faq.flatMap((f) => sentences(f.a).flatMap(checkSentence)),
    ...heads.filter((h) => VAGUE.test(h)).map((h): Found => ({ level: "fix", why: "a heading that does not name its subject", text: h })),
    ...heads.flatMap((h) => checkSentence(h).filter((f) => f.level === "fix")),
    ...(asked.length > MAX_QUESTIONS ? [{ level: "fix" as const, why: `${asked.length} headings are questions`, text: asked.join(" ") }] : []),
    ...faq.filter((f) => heads.some((h) => same(h) === same(f.q))).map((f): Found => ({ level: "fix", why: "a question that repeats a heading", text: f.q })),
    ...(promised && entries.length && promised !== entries.length ? [{ level: "fix" as const, why: `the title says ${promised} and there are ${entries.length} entries`, text: title }] : []),
    ...(opens.length >= SAME_START ? [{ level: "look" as const, why: `${opens.length} entries open with "X is a"`, text: opens.join(", ") }] : []),
  ];
}

function main(files: string[]) {
  const all = files.length ? files : readdirSync(GUIDES).map((f) => join(GUIDES, f));
  // The titles are read as text, so the check needs none of the app's code.
  const list = readFileSync("lib/guides.ts", "utf8");
  const titleOf = (slug: string) => list.split(`slug: "${slug}"`)[1]?.match(/title: "([^"]+)"/)?.[1] ?? "";
  const found = all.map((file) => ({ file, found: checkWriting(readFileSync(file, "utf8"), titleOf(basename(file, ".md"))) }));
  found.forEach(({ file, found: f }) => {
    const fix = f.filter((x) => x.level === "fix").length;
    console.log(`\n${file}: ${fix} to fix, ${f.length - fix} to look at`);
    f.forEach((x) => console.log(`  ${x.level === "fix" ? "Fix " : "Look"}  ${x.why}\n        ${x.text}`));
  });
  if (found.some((x) => x.found.some((f) => f.level === "fix"))) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main(process.argv.slice(2));
