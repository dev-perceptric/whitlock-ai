import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { pieces, readGuide, toBlocks, type Block } from "../lib/guide-text";
import SCHEDULE from "../content/schedule.json";
import { guidePath, GUIDES, GUIDES_PATH, guideText, liveGuide, liveText, nextGuides } from "../lib/guides";
import { otherAddress } from "../lib/site";
import { pictureOf, pictureSrc } from "../lib/pictures";
import { matchTools } from "../lib/quick-match";
import { TEMPLATES } from "../lib/templates";
import { caseItem, USES_PATH } from "../lib/use-cases";

const guideItem = (slug: string) => GUIDES.find((g) => g.slug === slug);
const texts = GUIDES.map((g) => ({ ...g, text: guideText(g.slug), read: readGuide(guideText(g.slug)) }));

test("the list and the files match", () => {
  assert.deepEqual(readdirSync("content/guides").sort(), GUIDES.map((g) => `${g.slug}.md`).sort());
});

test("titles and descriptions are different and fit a search result", () => {
  (["title", "h1", "description"] as const).forEach((k) => assert.equal(new Set(GUIDES.map((g) => g[k])).size, GUIDES.length, k));
  GUIDES.forEach((g) => {
    assert.ok(g.title.length <= 60, `${g.title}: ${g.title.length}`);
    assert.ok(g.description.length <= 160, `${g.slug}: ${g.description.length}`);
  });
});

test("every guide opens with an answer, has questions, and leads to three others", () => {
  texts.forEach(({ slug, read, next }) => {
    assert.equal(read.intro[0].kind, "p", slug);
    assert.ok(read.faq.length >= 3 && read.faq.every((f) => f.q && f.a), slug);
    assert.equal(new Set(read.sections.map((s) => s.id)).size, read.sections.length, slug);
    assert.equal(new Set(next).size, 3, slug);
    assert.ok(next.every((n) => n !== slug && guideItem(n)), slug);
  });
});

test("links and pictures inside the guides exist", () => {
  texts.forEach(({ slug, text }) => {
    const inside = pieces(text).flatMap((p) => (p.href?.startsWith("/") ? [p.href] : []));
    inside.forEach((href) => {
      const [, area, item] = href.split("/");
      const ok = existsSync(`public${href}`) || (`/${area}` === GUIDES_PATH ? guideItem(item) : `/${area}` === USES_PATH ? !item || caseItem(item) : existsSync(`app/${area}/page.tsx`));
      assert.ok(ok, `${slug} links to ${href}`);
    });
    assert.ok(!text.includes("{"), `${slug} has a value that was not filled in`);
  });
});

test("each picture an article shows is in the list, once per article", () => {
  texts.forEach(({ slug, text }) => {
    const names = toBlocks(text.split("\n")).flatMap((b) => (b.kind === "shot" ? [b.name] : []));
    names.forEach((n) => {
      const { alt, phone } = pictureOf(n);
      assert.ok(alt && [n, ...(phone ? [`${n}-phone`] : [])].every((f) => existsSync(`public${pictureSrc(f)}`)), `${slug}: ${n}`);
    });
    assert.equal(new Set(names).size, names.length, `${slug} shows a picture twice`);
    assert.equal(text.split("[shot").length - 1, names.length, `${slug} has a picture without a caption`);
  });
});

test("every product in a comparison has its own part and a source", () => {
  texts.filter((g) => g.kind === "list").forEach(({ slug, read }) => {
    const sources = JSON.stringify(read.sections.find((s) => s.id === "sources"));
    const tables = read.sections.flatMap((s) => s.blocks).filter((b): b is Extract<Block, { kind: "table" }> => b.kind === "table");
    const tools = read.sections.filter((s) => s.n).map((s) => s.title);
    assert.ok(tables.some((t) => JSON.stringify(t.rows.map((r) => r[0])) === JSON.stringify(tools)), `${slug}: a table of the same tools in the same order`);
    assert.ok(sources.split("https://").length > tools.length - 1, `${slug}: a source for each product`);
  });
});

test("a quick match names only tools on the list", () => {
  texts.forEach(({ slug, read }) => {
    const asked = read.sections.flatMap((s) => s.blocks).flatMap((b) => (b.kind === "match" ? b.questions : []));
    const named = new Set(asked.flatMap((q) => q.answers.flatMap((a) => a.tools)));
    const tools = read.sections.filter((s) => s.n).map((s) => s.title);
    if (asked.length) assert.deepEqual([...named].sort(), [...tools].sort(), slug);
  });
});

test("a quick match fits the work first", () => {
  const questions = [
    { ask: "What for?", answers: [{ label: "Contracts", tools: ["A", "B"] }, { label: "Research", tools: ["C"] }] },
    { ask: "Where?", answers: [{ label: "Word", tools: ["B", "C"] }] },
  ];
  assert.deepEqual(matchTools(questions, [0, 0]), [{ tool: "B", fits: ["Contracts", "Word"] }, { tool: "A", fits: ["Contracts"] }]);
});

test("every article has a day, and stays hidden until 9 in the morning in New York", (t) => {
  assert.deepEqual(Object.keys(SCHEDULE).sort(), GUIDES.map((g) => g.slug).sort());
  const last = GUIDES[0];
  const nine = Date.parse(`${last.date}T14:00:00Z`);
  t.mock.timers.enable({ apis: ["Date"], now: nine - 1 });
  assert.equal(liveGuide(last.slug), undefined);
  assert.ok(nextGuides(last).every((g) => g.date < last.date));
  t.mock.timers.setTime(nine);
  assert.equal(liveGuide(last.slug)?.slug, last.slug);
  assert.equal(nextGuides(last).length, 3);
});

test("a link to an article that is still to come is plain words", (t) => {
  const first = GUIDES.at(-1)!;
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse(`${first.date}T14:00:00Z`) });
  GUIDES.forEach((g) => pieces(liveText(g.slug)).forEach((p) => p.href?.startsWith("/blog/") && !existsSync(`public${p.href}`) && assert.ok(liveGuide(p.href.split("/")[2]), p.href)));
});

test("the tools on a list are numbered in order", () => {
  texts.forEach(({ slug, read }) => {
    const numbers = read.sections.flatMap((s) => s.n ?? []);
    assert.deepEqual(numbers, numbers.map((_, i) => i + 1), slug);
  });
});

test("the workflows named in the how-tos exist", () => {
  const names = new Set(TEMPLATES.map((t) => t.name));
  ["NDA review", "Deposition summary", "Lease abstract", "Lease renewal deadlines", "Chronology from documents", "Discovery request responses"].forEach((n) => {
    assert.ok(names.has(n), n);
    assert.ok(texts.some((g) => g.text.includes(`**${n}**`)), n);
  });
});

test("the reader finds each kind of block", () => {
  const kinds = toBlocks(["Text", "", "### Step", "- a", "- b", "", "1. one", "2. two", "", "> note", "", "| A | B |", "| --- | --- |", "| 1 | 2 |", "", "```", "ask", "", "again", "```", "[demo]", "[match]", "Q: Where?", "- Word: A, B", "[/match]", "+ good", "~ bad", "![A page](/blog/a.webp)", "[shot rule-33] Due in 30 days."]).map((b) => b.kind);
  assert.deepEqual(kinds, ["p", "h3", "ul", "ol", "quote", "table", "prompt", "demo", "match", "weigh", "picture", "shot"]);
  assert.deepEqual(pieces("See **this** and [that](/x)."), [{ text: "See " }, { text: "this", bold: true }, { text: " and " }, { text: "that", href: "/x" }, { text: "." }]);
});

test("the main address keeps the guides", () => {
  const before = { APP_URL: process.env.APP_URL, SITE_URL: process.env.SITE_URL };
  Object.assign(process.env, { APP_URL: "https://app.example.com", SITE_URL: "https://example.com" });
  assert.equal(otherAddress("example.com", guidePath(GUIDES[0].slug), ""), null);
  Object.entries(before).forEach(([k, v]) => (v === undefined ? delete process.env[k] : (process.env[k] = v)));
});
