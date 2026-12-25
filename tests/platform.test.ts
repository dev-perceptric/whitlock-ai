import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { MORE_SAMPLES, SAMPLES, type Sample } from "../components/platform/samples";
import { PLATFORM_ITEMS } from "../lib/platform";
import { AREA_ITEMS } from "../lib/practice-areas";
import { USE_ITEMS } from "../lib/use-cases";
import { PRACTICE_AREAS, TEMPLATES } from "../lib/templates";

const read = (name: string) => readFileSync(path.join(import.meta.dirname, "..", "components", "platform", name), "utf8");
const pages = read("pages.tsx");
const areas = read("areas.ts");
const cases = read("cases.ts").split("CASE_CONTENT:")[1];
/** One page's part of a file. Its key has quotes only when the name needs them. */
const part = (file: string, slug: string) => (file.split(`\n  "${slug}": {`)[1] ?? file.split(`\n  ${slug}: {`)[1])?.split("\n  },\n")[0] ?? "";
const section = (slug: string) => part(pages, slug);
const all = [...PLATFORM_ITEMS.map((i) => section(i.slug)), ...AREA_ITEMS.map((i) => part(areas, i.slug)), ...USE_ITEMS.map((i) => part(cases, i.slug))];
const field = (text: string, name: string) => text.split(`\n    ${name}: `)[1]?.split("\n")[0] ?? "";

test("every page has its own title, description and headline", () => {
  for (const name of ["title", "description", "h1"]) {
    const values = all.map((text) => field(text, name));
    assert.ok(values.every(Boolean), name);
    assert.equal(new Set(values).size, all.length, name);
  }
});

test("a page never lists itself as related", () => {
  for (const { slug } of PLATFORM_ITEMS) assert.ok(!field(section(slug), "related").includes(`"${slug}"`), slug);
});

test("every practice area with workflows has a page, apart from General", () => {
  assert.deepEqual(AREA_ITEMS.map((i) => i.area).sort(), PRACTICE_AREAS.filter((a) => a !== "General").sort());
  for (const { area } of AREA_ITEMS) assert.ok(TEMPLATES.some((t) => t.practiceArea === area), area);
});

// Take this out when the medical privacy agreements are in place, along with the same note on the homepage.
test("the medical pages ask people not to use real records yet", () => {
  for (const slug of ["medical-chronologies", "medical-specials", "settlement-demands"]) {
    assert.ok(section(slug).includes("care: NO_REAL_RECORDS"), slug);
    assert.ok(section(slug).includes("REAL_RECORDS,"), slug);
  }
  assert.ok(part(areas, "personal-injury").includes("care: NO_REAL_RECORDS"));
  assert.ok(part(areas, "personal-injury").includes("REAL_RECORDS,"));
});

const extras = read("extras.tsx");
const names = (text: string, before: string) => text.split(before).slice(1).map((t) => t.slice(0, t.indexOf('"')));

const briefs = [...AREA_ITEMS.map((i) => part(areas, i.slug)), ...USE_ITEMS.map((i) => part(cases, i.slug))];

test("every page plays three different scenes", () => {
  for (const text of all) {
    const clips = names(text, 'clip: "');
    assert.equal(clips.length, 3, field(text, "title"));
    assert.equal(new Set(clips).size, 3, field(text, "title"));
  }
});

test("every Platform page has three different photos", () => {
  for (const { slug } of PLATFORM_ITEMS) {
    const extra = part(extras, slug);
    const photos = names(extra, 'photo: "');
    assert.equal(photos.length, 3, slug);
    assert.equal(new Set(photos).size, 3, `${slug}: ${photos.join(" ")}`);
  }
});

// These pages only show the features that matter most. Details belong on the Platform pages.
test("practice-area and use-case pages stay short", () => {
  for (const text of briefs) {
    const name = field(text, "title");
    const texts = (from: string, to: string) => [...text.split(`\n    ${from}: [`)[1].split(`\n    ${to}: `)[0].matchAll(/text: "([^"]*)"/g)].map((m) => m[1]);
    const does = texts("does", "outcome");
    const how = texts("how", "faq");
    assert.equal(does.length, 3, name);
    assert.equal(how.length, 3, name);
    for (const t of does) assert.ok(t.length <= 85, `${t.length}: ${t}`);
    for (const t of how) assert.ok(t.length <= 65, `${t.length}: ${t}`);
    assert.ok(field(text, "lede").length <= 110, field(text, "lede"));
    const asked = text.split("\n    faq: [")[1].split("\n    ],")[0].trim().split("\n");
    assert.equal(asked.length, 3, name);
  }
});

// The picture has to make sense at a glance, so it holds very few words.
test("every picture has few words", () => {
  const pictures: [string, Sample][] = [...Object.entries(SAMPLES), ...Object.entries(MORE_SAMPLES)];
  assert.ok(pictures.length >= PLATFORM_ITEMS.length + AREA_ITEMS.length + USE_ITEMS.length);
  for (const [name, { to, rows, docs, heads }] of pictures) {
    assert.ok(to.length <= 36, to);
    for (const r of rows) {
      assert.ok(r.seen.split(" ").length <= 6, r.seen);
      assert.ok(r.says.length <= 36, r.says);
      assert.ok((r.fix ?? "").length <= 30, r.fix);
      assert.ok(!(r.fix && r.mark), r.says);
      assert.equal(Boolean(r.cells), Boolean(heads), name);
    }
    if (docs) assert.equal(new Set(docs).size, 3, name);
  }
});

test("each use case has a real workflow behind it", () => {
  for (const { workflow } of USE_ITEMS) assert.ok(TEMPLATES.some((t) => t.name === workflow), workflow);
});

test("a practice-area page always ends on a full row of links", () => {
  for (const { slug } of AREA_ITEMS) {
    const also = [...field(part(areas, slug), "also").matchAll(/"([^"]+)"/g)].filter(([, n]) => PLATFORM_ITEMS.some((i) => i.slug === n));
    const links = USE_ITEMS.filter((u) => u.area === slug).length + also.length;
    assert.ok(links === 3 || links === 4, `${slug}: ${links}`);
  }
});

test("every practice area and use case is in the header menu", () => {
  const menu = readFileSync(path.join(import.meta.dirname, "..", "components", "home", "SiteMenu.tsx"), "utf8");
  assert.ok(menu.includes("AREA_ITEMS.map") && menu.includes("USE_ITEMS.map"));
  // The use-case menu is split by area, so an area with use cases needs a column.
  for (const area of new Set(USE_ITEMS.map((u) => u.area))) assert.ok(menu.includes(`cases("${area}")`), area);
});

test("titles and descriptions fit in a search result", () => {
  for (const text of briefs) {
    const [title, description] = ["title", "description"].map((n) => field(text, n).slice(1, -2));
    assert.ok(title.length <= 65, `${title.length}: ${title}`);
    assert.ok(description.length <= 160, `${description.length}: ${description}`);
  }
});

// These pages speak formally: no contractions, and no notes about the samples.
test("the public pages keep a professional tone", () => {
  const texts = [pages, areas, extras, cases, read("samples.ts")].flatMap((file) => [...file.matchAll(/(?:title|description|h1|lede|text|q|a|say|care|says|to|from|size|fix): "((?:[^"\\\\]|\\\\.)*)"/g)].map((m) => m[1]));
  assert.ok(texts.length > 300, String(texts.length));
  const off = texts.filter((t) => /\b\w+(?:n’t|’(?:ll|re|ve|d|m))\b|\b(?:it|that|there|what|here|who|let)’s\b|made[- ]up|!/i.test(t));
  assert.deepEqual(off, []);
});

test("the two people in the closing section do not also appear higher up the page", () => {
  const photos = names(extras + areas + read("cases.ts"), 'photo: "');
  assert.ok(!photos.includes("partner") && !photos.includes("associate"));
});
