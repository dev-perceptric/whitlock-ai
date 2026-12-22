// The wording of records request letters: both kinds, the blanks, and the second letter.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerDays, dueFor, letterBody, letterHead, secondBody, type LetterFields } from "../lib/request-letters";
import { newItem } from "../lib/request-items";
import type { MissingItem } from "../lib/missing-records";

const line = (ask: string, more: Partial<MissingItem> = {}) => newItem({ kind: "bill", title: "t", why: "", keys: [ask], sources: [], provider: "Summit Orthopedics", dates: [], ask, ...more });
const FIELDS: LetterFields = {
  kind: "firm",
  provider: "Summit Orthopedics",
  address: "100 Main Street\nPortland, OR 97201\nFax 503 555 0100",
  patient: "Dana Reyes",
  born_on: "1988-05-04",
  care_from: "2026-03-14",
  care_to: null,
  reply_to: "Reyes Law Group\n1 Court Square\nrecords@example.com",
  signer: "Sam Lee",
  items: [line("An itemized bill for care on June 10, 2026"), line("The report for MRI of the left knee, ordered on April 1, 2026")],
};
const patient: LetterFields = { ...FIELDS, kind: "patient", reply_to: "Dana Reyes\n5 Elm Street", signer: "Dana Reyes" };
const DAY = "2026-12-22";
/** The day providers must follow the 2026 HIPAA rule, 91 FR 74848. */
const NEW_RULE = "2027-07-19";

test("the top of the letter says who, where, whose records and which dates", () => {
  assert.deepEqual(letterHead(FIELDS, DAY), {
    from: ["Reyes Law Group", "1 Court Square", "records@example.com"],
    date: "December 22, 2026",
    to: ["Summit Orthopedics", "100 Main Street", "Portland, OR 97201", "Fax 503 555 0100"],
    about: [
      ["Re", "Request for medical records and bills"],
      ["Patient", "Dana Reyes"],
      ["Date of birth", "May 4, 1988"],
      ["Dates of care", "March 14, 2026 to the present"],
    ],
  });
  assert.deepEqual(letterHead({ ...FIELDS, care_to: "2026-06-10" }, DAY).about.at(-1), ["Dates of care", "March 14, 2026 to June 10, 2026"]);
  assert.deepEqual(letterHead({ ...FIELDS, care_from: null, care_to: "2026-06-10" }, DAY).about.at(-1), ["Dates of care", "Up to June 10, 2026"]);
});

test("anything left blank shows as a note to fill in", () => {
  const h = letterHead({ ...FIELDS, address: "", born_on: null, care_from: null, reply_to: "" }, DAY);
  assert.deepEqual(h.from, ["[ADD: your firm's name and address]"]);
  assert.deepEqual(h.to, ["Summit Orthopedics", "[ADD: the provider's address]"]);
  assert.deepEqual(h.about.slice(2), [["Date of birth", "[ADD: date of birth]"]], "no dates means no line about dates");
  assert.deepEqual(letterHead({ ...patient, reply_to: "" }, DAY).from, ["[ADD: your client's name and address]"]);
});

test("the firm's letter lists what's needed, points to the signed authorization and claims no legal deadline", () => {
  const body = letterBody(FIELDS, DAY);
  assert.match(body, /1\. An itemized bill for care on June 10, 2026\.\n2\. The report for MRI of the left knee, ordered on April 1, 2026\./);
  assert.match(body, /Dana Reyes's signed HIPAA authorization is enclosed/);
  assert.match(body, /within 30 days/);
  assert.match(body, /Sam Lee/);
  assert.match(body, /Enclosed: signed HIPAA authorization/);
  assert.doesNotMatch(body, /164\.524|you must|required by/);
});

test("the client's own letter uses the right of access, with the time limit in force that day", () => {
  const before = letterBody(patient, DAY);
  assert.match(before, /45 CFR 164\.524/);
  assert.match(before, /up to 30 days/);
  assert.match(before, /copying, supplies and postage/);
  assert.doesNotMatch(before, /authorization|We represent/);
  assert.match(letterBody(patient, NEW_RULE), /up to 15 calendar days/);
  assert.match(letterBody(patient, "2027-07-18"), /up to 30 days/);
});

test("the due date follows the same limit, and the firm's own letter gives 30 days", () => {
  assert.deepEqual([answerDays("patient", DAY), answerDays("patient", NEW_RULE), answerDays("firm", DAY), answerDays("firm", NEW_RULE)], [30, 15, 30, 30]);
  assert.equal(dueFor("firm", DAY), "2027-01-21");
  assert.equal(dueFor("patient", NEW_RULE), "2027-08-03");
});

test("one item reads as one, and an ask with its own sentences keeps them", () => {
  assert.match(letterBody({ ...FIELDS, items: [line("An itemized bill for care on June 10, 2026")] }, DAY), /the following:\n\n1\. An itemized bill for care on June 10, 2026\./);
  assert.match(letterBody({ ...FIELDS, items: [line("Records for any visits. If there were none, a short note that says so")] }, DAY), /1\. Records for any visits\. If there were none, a short note that says so\.\n/);
});

test("the second letter names the first one and asks only for what's still missing", () => {
  const items = [{ ...FIELDS.items[0], state: "in" as const }, { ...FIELDS.items[1], state: "part" as const, left: "The second page of the MRI report" }, { ...line("Something settled"), state: "dropped" as const }];
  const body = secondBody({ ...FIELDS, items }, "2026-12-22");
  assert.match(body, /On December 22, 2026,/);
  assert.match(body, /Thank you for what you've sent so far/);
  assert.match(body, /1\. The second page of the MRI report\./);
  assert.doesNotMatch(body, /June 10|settled/);
  assert.match(body, /within 14 days/);
  const none = secondBody(FIELDS, "2026-12-22");
  assert.doesNotMatch(none, /Thank you for what you've sent so far/);
  assert.match(none, /1\. An itemized bill for care on June 10, 2026\.\n2\. The report/);
  assert.match(secondBody(patient, "2026-12-22"), /45 CFR 164\.524/);
});
