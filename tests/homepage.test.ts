import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { PROPS } from "../lib/hairline/props/index";

const HOME = path.join(import.meta.dirname, "..", "components", "home");
const cast = readFileSync(path.join(HOME, "cast.ts"), "utf8");
const credits = readFileSync(path.join(HOME, "photos", "CREDITS.md"), "utf8");
const code = readdirSync(HOME, { recursive: true, encoding: "utf8" })
  .filter((f) => f.endsWith(".ts") || f.endsWith(".tsx"))
  .map((f) => readFileSync(path.join(HOME, f), "utf8"));

/** The words in a file that sit between two pieces of text, in order. */
const between = (text: string, start: string, end: string) => text.split(start).slice(1).map((part) => part.slice(0, part.indexOf(end)));

test("each person in the last scene has their own photo and their own object on the bench", () => {
  assert.deepEqual(between(cast, 'prop: "', '"').sort(), Object.keys(PROPS).sort());
  assert.equal(new Set(between(cast, ", photo: ", ",")).size, Object.keys(PROPS).length);
});

test("every photo on the page is credited, and every credit is still used", () => {
  const listed = credits.split("\n").flatMap((l) => (l.includes(".webp |") ? [l.slice(2, l.indexOf(".webp"))] : []));
  const files = readdirSync(path.join(HOME, "photos")).flatMap((f) => (f.endsWith(".webp") ? [f.slice(0, -5)] : []));
  const used = new Set(code.flatMap((text) => between(text, "photos/", '.webp"')));
  assert.deepEqual([...used].sort(), listed.sort());
  assert.deepEqual(files.sort(), listed.sort());
});

test("every link inside the page goes to something on it", () => {
  const all = code.join("\n");
  const links = [...between(all, 'href="#', '"'), ...between(all, 'to: "#', '"')];
  const missing = links.filter((id) => !all.includes(`id="${id}"`) && !all.includes(`id: "${id}"`));
  assert.ok(links.length > 0);
  assert.deepEqual(missing, []);
});
