import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { PLATFORM_ITEMS } from "../lib/platform";
import { AREA_ITEMS } from "../lib/practice-areas";
import { USE_ITEMS } from "../lib/use-cases";
import { PRACTICE_AREAS, TEMPLATES } from "../lib/templates";

const read = (name: string) => readFileSync(path.join(import.meta.dirname, "..", "components", "platform", name), "utf8");
const pages = read("pages.tsx");
const areas = read("areas.tsx");
const cases = read("cases.tsx").split("CASE_CONTENT:")[1];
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

test("every page plays three different scenes", () => {
  for (const text of all) {
    const clips = names(text, 'clip: "');
    assert.equal(clips.length, 3, field(text, "title"));
    assert.equal(new Set(clips).size, 3, field(text, "title"));
  }
});

test("every page has at least two things to try, and no photo shows up twice", () => {
  const each = [...PLATFORM_ITEMS.map((i) => ({ slug: i.slug as string, file: pages })), ...AREA_ITEMS.map((i) => ({ slug: i.slug as string, file: areas }))];
  const twice: string[] = [];
  for (const { slug, file } of each) {
    const page = part(file, slug);
    const extra = part(extras, slug);
    assert.ok(field(extra, "shows") && field(extra, "shows") !== "[],", slug);
    const main = page.split("photo: { src: ")[1]?.split(",")[0];
    const photos = [main, ...names(extra, 'photo: "'), ...names(extra, 'wide: "')];
    assert.equal(photos.length, 5, slug);
    if (new Set(photos).size < 5) twice.push(`${slug}: ${photos.join(" ")}`);
  }
  assert.deepEqual(twice, []);
});

test("the practice-areas page shows a sample job for every area", () => {
  const hub = areas.split("AREAS_OVERVIEW")[1];
  assert.deepEqual(names(hub, '{ area: "'), AREA_ITEMS.map((a) => a.name));
});

test("each use case has its own page, a real workflow, two demos and five different photos", () => {
  const [content, more] = cases.split("CASE_EXTRAS:");
  for (const { slug, workflow } of USE_ITEMS) {
    assert.ok(TEMPLATES.some((t) => t.name === workflow), workflow);
    const page = part(content, slug);
    assert.ok(page.includes(`READ["${slug}"]`) && field(page, "second"), slug);
    const extra = part(more, slug);
    const photos = [field(page, "photo").replace(/GALLERY\.|,/g, ""), ...names(extra, 'photo: "'), ...names(extra, 'wide: "')];
    assert.equal(new Set(photos).size, 5, `${slug}: ${photos.join(" ")}`);
  }
});

test("titles and descriptions fit in a search result", () => {
  for (const text of USE_ITEMS.map((i) => part(cases, i.slug))) {
    const [title, description] = ["title", "description"].map((n) => field(text, n).slice(1, -2));
    assert.ok(title.length <= 65, `${title.length}: ${title}`);
    assert.ok(description.length <= 160, `${description.length}: ${description}`);
  }
});
