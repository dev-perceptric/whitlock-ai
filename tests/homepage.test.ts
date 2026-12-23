import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { PROPS } from "../lib/hairline/props/index";

const HOME = path.join(import.meta.dirname, "..", "components", "home");
const cast = readFileSync(path.join(HOME, "cast.ts"), "utf8");
const credits = readFileSync(path.join(HOME, "photos", "CREDITS.md"), "utf8");
/** The text values of one field in the cast list, in order. */
const field = (name: string) => cast.split("\n").flatMap((l) => (l.startsWith(`    ${name}: `) ? [l.slice(name.length + 6, -1).replaceAll('"', "")] : []));

test("each person has their own photo and their own object on the bench", () => {
  assert.deepEqual(field("prop").sort(), Object.keys(PROPS).sort());
  assert.equal(new Set(field("photo")).size, field("prop").length);
});

test("every photo is credited with the same link the page shows", () => {
  const photos = field("photo"), links = field("photoHref");
  photos.forEach((p, i) => {
    const row = credits.split("\n").find((l) => l.startsWith(`| ${p}.webp |`));
    assert.ok(row?.includes(links[i]), `${p} is credited with ${links[i]}`);
  });
});
