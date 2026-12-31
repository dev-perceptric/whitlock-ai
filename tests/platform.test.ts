import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { DEMOS, PAGE_DEMO, type Step } from "../components/demo/demos";
import { POINTS } from "../components/demo/points";
import { INDUSTRY_ITEMS } from "../lib/industries";
import { PLATFORM_ITEMS } from "../lib/platform";
import { AREA_ITEMS } from "../lib/practice-areas";
import { TEAM_ITEMS } from "../lib/teams";
import { USE_ITEMS } from "../lib/use-cases";
import { PROOFS, type Proof } from "../components/platform/proofs";
import { PRACTICE_AREAS, TEMPLATES } from "../lib/templates";

const read = (name: string) => readFileSync(path.join(import.meta.dirname, "..", "components", "platform", name), "utf8");
const pages = read("pages.tsx");
const areas = read("areas.ts");
const industries = read("industries.ts");
const teams = read("teams.ts");
const cases = read("cases.ts").split("CASE_CONTENT:")[1];
/** One page's part of a file. Its key has quotes only when the name needs them. */
const part = (file: string, slug: string) => (file.split(`\n  "${slug}": {`)[1] ?? file.split(`\n  ${slug}: {`)[1])?.split("\n  },\n")[0] ?? "";
const section = (slug: string) => part(pages, slug);
const all = [...PLATFORM_ITEMS.map((i) => section(i.slug)), ...AREA_ITEMS.map((i) => part(areas, i.slug)), ...USE_ITEMS.map((i) => part(cases, i.slug)), ...INDUSTRY_ITEMS.map((i) => part(industries, i.slug)), ...TEAM_ITEMS.map((i) => part(teams, i.slug))];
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
  for (const text of [part(areas, "personal-injury"), part(industries, "healthcare")]) {
    assert.ok(text.includes("care: NO_REAL_RECORDS"));
    assert.ok(text.includes("REAL_RECORDS,"));
  }
});

const extras = read("extras.tsx");
const names = (text: string, before: string) => text.split(before).slice(1).map((t) => t.slice(0, t.indexOf('"')));

const briefs = [...AREA_ITEMS.map((i) => part(areas, i.slug)), ...USE_ITEMS.map((i) => part(cases, i.slug)), ...INDUSTRY_ITEMS.map((i) => part(industries, i.slug)), ...TEAM_ITEMS.map((i) => part(teams, i.slug))];

test("every page shows three different documents", () => {
  for (const text of all) {
    const clips = names(text, 'clip: "');
    assert.equal(clips.length, 3, field(text, "title"));
    assert.equal(new Set(clips).size, 3, field(text, "title"));
  }
});

test("every point in a document window has its passage, or says that none was found", () => {
  for (const [name, proof] of Object.entries(PROOFS) as [string, Proof][]) {
    assert.ok(proof.items.length >= 3 && proof.items.length <= 4, name);
    proof.items.forEach((item, i) => {
      const doc = proof.docs[item.doc ?? 0];
      assert.ok(doc, `${name}: ${item.say}`);
      const found = doc.lines.some((l) => new RegExp(`\\{${item.mark ?? i + 1}[|+-]`).test(l));
      // Someone blocked by an ethical wall sees no page, so there is nothing to mark.
      if (!name.startsWith("wall")) assert.ok(found !== Boolean(item.none), `${name}: ${item.say}`);
    });
    proof.docs.forEach((_, i) => assert.ok(proof.items.some((item) => (item.doc ?? 0) === i), `${name}: page ${i} never opens`));
  }
});

test("the medical examples use sample records", () => {
  for (const name of ["gap", "missing", "duplicate", "check", "demand", "confirm"] as const) {
    for (const { file } of PROOFS[name].docs) assert.ok(file.startsWith("Sample "), file);
  }
});

// These pages only show the features that matter most. Details belong on the Platform pages.
test("practice-area, use-case, industry and team pages stay short", () => {
  for (const text of briefs) {
    const name = field(text, "title");
    const texts = (from: string, to: string) => [...text.split(`\n    ${from}: [`)[1].split(`\n    ${to}: `)[0].matchAll(/text: "([^"]*)"/g)].map((m) => m[1]);
    const does = texts("does", "steps");
    const how = texts("how", "faq");
    assert.equal(does.length, 3, name);
    assert.equal(how.length, 3, name);
    for (const t of does) assert.ok(t.length <= 190, `${t.length}: ${t}`);
    for (const t of how) assert.ok(t.length <= 120, `${t.length}: ${t}`);
    assert.ok(field(text, "lede").length <= 145, field(text, "lede"));
    const asked = text.split("\n    faq: [")[1].split("\n    ],")[0].trim().split("\n");
    assert.equal(asked.length, 3, name);
  }
});

test("every demo has its pictures, and labels short enough for a phone", () => {
  for (const [name, steps] of Object.entries(DEMOS) as [keyof typeof DEMOS, Step[]][]) {
    assert.ok(steps.length === 2 || steps.length === 3, name);
    assert.equal(POINTS[name].length, steps.length, name);
    steps.forEach(({ label, alt }, i) => {
      assert.ok(label.length <= 24, label);
      assert.ok(alt.length >= 20, alt);
      for (const end of ["", "-phone"]) assert.ok(existsSync(path.join(import.meta.dirname, "..", "public", "demo", `${name}-${i + 1}${end}.webp`)), `${name}-${i + 1}${end}`);
    });
  }
  for (const { slug } of [...PLATFORM_ITEMS, ...AREA_ITEMS, ...USE_ITEMS, ...INDUSTRY_ITEMS]) assert.ok(PAGE_DEMO[slug] in DEMOS, slug);
});

test("the pictures and videos load from the main address, without a visit to the app", () => {
  const matcher = readFileSync(path.join(import.meta.dirname, "..", "proxy.ts"), "utf8").match(/source: "([^"]+)"/)?.[1] ?? "";
  const pages = new RegExp(`^${matcher.replaceAll("\\\\", "\\")}$`);
  assert.ok(pages.test("/pricing"));
  for (const file of ["/demo/search-1.webp", "/demo/search-1-phone.webp", "/home/app-demo.webp", "/home/app-demo.mp4"]) assert.ok(!pages.test(file), file);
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

test("every practice area, use case, industry and team is in the header menu", () => {
  const menu = readFileSync(path.join(import.meta.dirname, "..", "components", "home", "SiteMenu.tsx"), "utf8");
  assert.ok(menu.includes("AREA_ITEMS.map") && menu.includes("USE_ITEMS.map") && menu.includes("INDUSTRY_ITEMS.map") && menu.includes("TEAM_ITEMS.map"));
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

// These pages speak formally: no contractions, and no notes about the made-up files.
test("the public pages keep a professional tone", () => {
  const texts = [pages, areas, industries, teams, extras, cases, read("../demo/demos.ts"), read("../demo/WorksWith.tsx"), read("../home/Product.tsx"), read("../home/HomePage.tsx")].flatMap((file) => [...file.matchAll(/(?:title|description|h1|lede|text|q|a|say|care): "((?:[^"\\\\]|\\\\.)*)"/g)].map((m) => m[1]));
  texts.push(...Object.values(DEMOS).flat().flatMap((s) => [s.label, s.alt]));
  texts.push(...(Object.values(PROOFS) as Proof[]).flatMap((p) => [p.tag, p.shows, p.title, p.ask ?? "", p.done ?? "", ...p.items.flatMap((i) => [i.say, i.sub ?? "", i.none ?? ""])]));
  assert.ok(texts.length > 300, String(texts.length));
  const off = texts.filter((t) => /\b\w+(?:n’t|’(?:ll|re|ve|d|m))\b|\b(?:it|that|there|what|here|who|let)’s\b|made[- ]up|!/i.test(t));
  assert.deepEqual(off, []);
});
