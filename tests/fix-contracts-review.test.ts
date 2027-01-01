// The proofreader's numbers, laws and definitions, and how a playbook is picked. No database needed.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { matchPlaybook } from "../lib/full-review";
import { findPeriod } from "../lib/contract-terms";
import { proofread, wordsToNumber, type ProofKind } from "../lib/proofread";

const of = (kind: ProofKind, ...paragraphs: string[]) => proofread(paragraphs).filter((i) => i.kind === kind);

test("numbers over one hundred are read whole", () => {
  const numbers: [string, number][] = [["three hundred sixty-five", 365], ["two hundred fifty", 250], ["one hundred and twenty", 120], ["two thousand five hundred", 2500], ["one million two hundred thousand", 1_200_000], ["forty-five hundred", 4500], ["ninety", 90]];
  numbers.forEach(([words, n]) => {
    assert.equal(wordsToNumber(words), n, words);
    assert.deepEqual(of("number_mismatch", `Within ${words} (${n}) days.`), [], words);
  });
  assert.deepEqual([findPeriod("for one hundred and twenty days")?.amount, findPeriod("for two hundred days")?.text, findPeriod("lasts two (2) years")?.text], [120, "two hundred days", "two (2) years"]);
  ["nineteen ninety", "hundred", "five and ten", "ten and", "several"].forEach((w) => assert.equal(wordsToNumber(w), null, w));
});

test("a real mismatch over one hundred is found, and the fix keeps the whole number", () => {
  assert.deepEqual(of("number_mismatch", "Within three hundred sixty-five (360) days.")[0].edit, { find: "three hundred sixty-five (360)", replace: "three hundred sixty-five (365)" });
  assert.deepEqual(of("number_mismatch", "Between five and ten (12) days.")[0].edit, { find: "ten (12)", replace: "ten (10)" });
  assert.deepEqual(of("number_mismatch", "For several hundred (300) people in nineteen ninety (1990)."), []);
});

test("sections of laws are not cross-references", () => {
  const body = ["1. Term. One year.", "2. Tax. See below."];
  ["Section 409A of the Code applies.", "He waives Section 1542 of the Civil Code.", "Section 4(a)(2) of the Securities Act of 1933 applies.", "Sections 10 and 12 of the Exchange Act apply.", "Internal Revenue Code Section 501 applies.", "Under 42 U.S.C. Section 1983 he may sue."].forEach((t) =>
    assert.deepEqual(of("cross_reference", ...body, t), [], t),
  );
  ["As set out in Section 9.", "Under Section 9 of this Agreement.", "Section 9(a) applies, and the Code governs."].forEach((t) => assert.equal(of("cross_reference", ...body, t).length, 1, t));
});

test("a term defined with words before it in the brackets counts as defined", () => {
  const text = ['Ann and Bo (collectively, the "Selling Holders") sell.', 'Each of them (each, a "Covered Person") agrees.', "The Buyer pays the Selling Holders and the Covered Person."];
  assert.deepEqual(of("undefined_term", '"Price" means ten dollars.', ...text), []);
});

const books = ["Lease", "Master Services", "NDA", "Release", "Services", ""].map((contract_type, i) => ({ id: String(i), contract_type }));
const picked = (docType: string, filename = "file.docx") => matchPlaybook(books, docType, filename)?.contract_type;

test("the playbook is picked by whole words, the closest match first", () => {
  assert.equal(picked("Release"), "Release");
  assert.equal(picked("release agreement"), "Release");
  assert.equal(picked("", "Release v2.docx"), "Release");
  assert.equal(picked("", "Agenda for board.docx"), undefined);
  assert.equal(picked("", "Acme_NDA_final.docx"), "NDA");
  assert.equal(picked("Master Services Agreement"), "Master Services");
  assert.equal(picked("Lease", "NDA attached.docx"), "Lease", "the file's type counts before its name");
  assert.equal(picked("Agreement", "x.docx"), undefined);
  assert.equal(picked("Services Agreement", "x.docx"), "Services");
});
