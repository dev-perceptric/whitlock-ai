import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { PLATFORM_ITEMS } from "../lib/platform";

const pages = readFileSync(path.join(import.meta.dirname, "..", "components", "platform", "pages.tsx"), "utf8");
const section = (slug: string) => pages.split(`\n  "${slug}": {`)[1]?.split("\n  },\n")[0] ?? "";
const field = (text: string, name: string) => text.split(`\n    ${name}: `)[1]?.split("\n")[0] ?? "";

test("every platform page has its own title, description and headline", () => {
  for (const name of ["title", "description", "h1"]) {
    const all = PLATFORM_ITEMS.map((i) => field(section(i.slug), name));
    assert.ok(all.every(Boolean), name);
    assert.equal(new Set(all).size, PLATFORM_ITEMS.length, name);
  }
});

test("a page never lists itself as related", () => {
  for (const { slug } of PLATFORM_ITEMS) assert.ok(!field(section(slug), "related").includes(`"${slug}"`), slug);
});

// Take this out when the medical privacy agreements are in place, along with the same note on the homepage.
test("the medical pages ask people not to use real records yet", () => {
  for (const slug of ["medical-chronologies", "medical-specials", "settlement-demands"]) {
    assert.ok(section(slug).includes("care: NO_REAL_RECORDS"), slug);
    assert.ok(section(slug).includes("REAL_RECORDS,"), slug);
  }
});
