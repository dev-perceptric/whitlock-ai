import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { pieces, readGuide, toBlocks, type Block } from "../lib/guide-text";
import { guideItem, guidePath, GUIDES, GUIDES_PATH, guideText } from "../lib/guides";
import { otherAddress } from "../lib/site";
import { matchTools, QUICK_MATCH } from "../lib/quick-match";
import { checkWriting } from "../scripts/check-writing";
import { TEMPLATES } from "../lib/templates";
import { caseItem, USES_PATH } from "../lib/use-cases";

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

test("comparisons say who wrote them, when the facts were checked and where they came from", () => {
  texts.filter((g) => g.kind === "compare").forEach(({ slug, text, read }) => {
    assert.ok(text.includes("We make Whitlock"), slug);
    assert.ok(text.includes("checked on December 26, 2026"), slug);
    const sources = JSON.stringify(read.sections.find((s) => s.id === "sources"));
    const table = read.sections.concat({ id: "", title: "", blocks: read.intro }).flatMap((s) => s.blocks).find((b): b is Extract<Block, { kind: "table" }> => b.kind === "table");
    const others = (table?.rows ?? []).map((r) => r[0]).filter((n) => n !== "Whitlock");
    assert.ok(others.length >= 4, slug);
    // Each product in the table has its own part, and its maker or name is among the sources.
    others.forEach((n) => assert.ok(read.sections.some((s) => s.title === n), `${slug}: ${n}`));
    assert.ok(sources.split("https://").length > others.length, `${slug}: a source for each product`);
  });
});

test("a quick match names only tools on the list, and fits the work first", () => {
  Object.entries(QUICK_MATCH).forEach(([slug, questions]) => {
    const tools = readGuide(guideText(slug)).sections.filter((s) => s.n).map((s) => s.title);
    const named = new Set(questions.flatMap((q) => q.answers.flatMap((a) => a.tools)));
    assert.deepEqual([...named].sort(), [...tools].sort(), slug);
  });
  const lawyers = QUICK_MATCH["best-ai-for-lawyers"];
  assert.deepEqual(matchTools(lawyers, [0, 0, 0, 1]).map((m) => m.tool), ["Lexis+ with Protégé", "CoCounsel Legal", "Paxton"]);
  assert.deepEqual(matchTools(lawyers, [3, 2, 1, 2]), [{ tool: "Clio", fits: ["Matters and billing"] }]);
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

test("the guides follow the writing rules", () => {
  texts.forEach(({ slug, text, title }) => assert.deepEqual(checkWriting(text, title).filter((f) => f.level === "fix"), [], slug));
});

test("the reader finds each kind of block", () => {
  const kinds = toBlocks(["Text", "", "### Step", "- a", "- b", "", "1. one", "2. two", "", "> note", "", "| A | B |", "| --- | --- |", "| 1 | 2 |", "", "```", "ask", "", "again", "```", "[demo]", "[match]", "+ good", "~ bad", "![A page](/blog/a.webp)"]).map((b) => b.kind);
  assert.deepEqual(kinds, ["p", "h3", "ul", "ol", "quote", "table", "prompt", "demo", "match", "weigh", "picture"]);
  assert.deepEqual(pieces("See **this** and [that](/x)."), [{ text: "See " }, { text: "this", bold: true }, { text: " and " }, { text: "that", href: "/x" }, { text: "." }]);
});

test("the main address keeps the guides", () => {
  const before = { APP_URL: process.env.APP_URL, SITE_URL: process.env.SITE_URL };
  Object.assign(process.env, { APP_URL: "https://app.example.com", SITE_URL: "https://example.com" });
  assert.equal(otherAddress("example.com", guidePath(GUIDES[0].slug), ""), null);
  Object.entries(before).forEach(([k, v]) => (v === undefined ? delete process.env[k] : (process.env[k] = v)));
});
