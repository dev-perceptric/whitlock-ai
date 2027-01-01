// Court format: the caption, the numbered lines and what the form asks for before it builds.
import assert from "node:assert/strict";
import { test } from "node:test";
import JSZip from "jszip";
import { courtDocx, draftDocx } from "../lib/court-docx";
import { EMPTY_COURT, readCourt, type Court } from "../lib/court-paper";

const BASE: Court = { ...EMPTY_COURT, court: "Superior Court of the State of California\nCounty of Los Angeles", first: "Maria Reyes", second: "Harbor Lane Freight LLC\nTheo Marsh", title: "Opposition to Motion", signer: "Dana Okafor", barNumber: "000000", contact: "1 Court Square\ndana@example.com", client: "Plaintiff Maria Reyes" };
const DRAFT = "# Opposition to Motion\n\n## Argument\n\nThe light was red [2].\n\n> He was on a call.\n\n| Date | Event |\n|---|---|\n| March 2 | Collision |\n\n1. First point.";

async function parts(data: Buffer) {
  const zip = await JSZip.loadAsync(data);
  const read = async (match: string) => (await Promise.all(Object.keys(zip.files).filter((f) => f.startsWith(`word/${match}`)).map((f) => zip.files[f].async("string")))).join("");
  return { doc: await read("document"), header: await read("header"), footer: await read("footer") };
}
// Each piece of text in a Word file. In `<w:t xml:space="preserve">Hi</w:t>` it captures "Hi"; rejects `<w:tab/>`.
// Test: https://regex101.com/?flavor=javascript&flags=g&regex=%3Cw%3At%28%3F%3A%20%5B%5E%3E%5D%2A%29%3F%3E%28%5B%5E%3C%5D%2A%29%3C%2Fw%3At%3E&testString=%3Cw%3At%3EHi%3C%2Fw%3At%3E
const TEXT_RE = /<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g;
const textOf = (xml: string) => [...xml.matchAll(TEXT_RE)].map((m) => m[1]);
// A paragraph's line spacing. In `<w:spacing w:line="480" w:lineRule="exact"/>` it matches the whole tag; rejects `<w:ind/>`.
// Test: https://regex101.com/?flavor=javascript&flags=g&regex=%3Cw%3Aspacing%20%5B%5E%3E%5D%2A%3E&testString=%3Cw%3Aspacing%20w%3Aline%3D%22480%22%2F%3E
const SPACING_RE = /<w:spacing [^>]*>/g;

test("both papers carry the court, both sides, the title and a blank signature line", async () => {
  for (const paper of ["standard", "california"] as const) {
    const { doc } = await parts(await courtDocx(DRAFT, { ...BASE, paper }, new Set([2])));
    const text = textOf(doc);
    for (const t of ["SUPERIOR COURT OF THE STATE OF CALIFORNIA", "Maria Reyes,", "Plaintiff,", "Defendants.", "Case No. ____________________", "Dana Okafor", "Attorney for Plaintiff Maria Reyes"]) assert.ok(text.includes(t), `${paper}: ${t}`);
    assert.equal(text.filter((t) => t === "OPPOSITION TO MOTION").length, 1, "the title isn't repeated in the body");
    assert.ok(text.includes("The light was red."), "source marks are left out");
    assert.ok(text.some((t) => t.startsWith("________")), "a line to sign on");
  }
});

test("California paper numbers 28 lines and keeps every line of type on them", async () => {
  const { doc, header, footer } = await parts(await courtDocx(DRAFT, { ...BASE, paper: "california" }));
  assert.deepEqual(textOf(header), Array.from({ length: 28 }, (_, i) => String(i + 1)));
  assert.ok(textOf(footer).includes("OPPOSITION TO MOTION"));
  const spacing = doc.match(SPACING_RE) ?? [];
  assert.ok(spacing.length > 10);
  for (const s of spacing) {
    assert.ok(s.includes('w:lineRule="exact"'), s);
    // Only the lawyer's details are closer together, in a box exactly seven lines tall.
    assert.ok(s.includes('w:line="480"') || s.includes('w:line="240"'), s);
    assert.ok(!s.includes("w:after=") || s.includes('w:after="0"'), s);
  }
  assert.ok(doc.includes('w:hRule="exact"') && doc.includes('w:val="3360"'), "lines 1 to 7");
});

test("standard paper has no numbers in the margin, and shows the signer's contact details once", async () => {
  const { doc, header } = await parts(await courtDocx(DRAFT, BASE));
  assert.equal(header, "");
  assert.equal(textOf(doc).filter((t) => t === "dana@example.com").length, 1);
});

test("a draft with only a table, or nothing at all, still builds", async () => {
  for (const md of ["| a | b |\n|---|---|\n| c | d |", "---"]) assert.ok((await courtDocx(md, { ...BASE, paper: "california" })).length > 0);
});

test("a draft without court details stays a plain Word file", async () => {
  assert.equal(readCourt(undefined), null);
  assert.equal(readCourt(null), null);
  const { doc } = await parts(await draftDocx(DRAFT, "Memo", null));
  assert.ok(!textOf(doc).some((t) => t.startsWith("Case No.")));
});

test("missing or oversized details are refused in plain words", () => {
  assert.deepEqual(readCourt(BASE), BASE);
  const bad: [Partial<Record<keyof Court, unknown>>, string][] = [
    [{ paper: "legal" }, "kind of court paper"],
    [{ court: " " }, "court's name"],
    [{ second: "" }, "each side"],
    [{ title: "" }, "title of the paper"],
    [{ signer: "" }, "who signs"],
    [{ contact: "" }, "address, phone and email"],
    [{ caseNumber: "1".repeat(300) }, "too long"],
    [{ judge: 5 }, "too long"],
    [{ paper: "california", court: "a\nb\nc" }, "two lines"],
    [{ paper: "california", contact: Array(15).fill("line").join("\n") }, "too long for the space"],
  ];
  for (const [change, message] of bad) assert.throws(() => readCourt({ ...BASE, ...change }), (e: Error) => e.message.includes(message), message);
});
