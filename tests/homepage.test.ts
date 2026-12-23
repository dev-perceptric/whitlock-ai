import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { PROPS } from "../lib/hairline/props/index";

const HOME = path.join(import.meta.dirname, "..", "components", "home");
const cast = readFileSync(path.join(HOME, "cast.ts"), "utf8");
const credits = readFileSync(path.join(HOME, "photos", "CREDITS.md"), "utf8");
/** The text values of one field in the cast list, in order. */
const field = (name: string) => cast.split("\n").flatMap((l) => (l.startsWith(`    ${name}: `) ? [l.slice(name.length + 6, -1).replaceAll('"', "")] : []));

test("each feature has its own photo and its own object on the bench", () => {
  assert.deepEqual(field("prop").sort(), Object.keys(PROPS).sort());
  assert.equal(new Set(field("photo")).size, field("prop").length);
});

test("every photo on the page is credited, and every credit is still used", () => {
  const listed = credits.split("\n").flatMap((l) => (l.includes(".webp |") ? [l.slice(2, l.indexOf(".webp"))] : []));
  const files = readdirSync(path.join(HOME, "photos")).flatMap((f) => (f.endsWith(".webp") ? [f.slice(0, -5)] : []));
  assert.deepEqual(field("photo").sort(), listed.sort());
  assert.deepEqual(files.sort(), listed.sort());
});
