// Records requests, the parts with no database: who to ask for each missing line, one letter per
// provider, and how a reply changes a request.
import { test } from "node:test";
import assert from "node:assert/strict";
import { findMissing, pageLabels, type Clue, type FinderFact, type MissingItem } from "../lib/missing-records";
import { groupLines, itemNow, joinLetters, newItem, statusNow, type RequestItem } from "../lib/request-items";

const LOSS = "2026-03-14";
let n = 0;
const clue = (kind: Clue["kind"], provider: string, more: Partial<Clue> = {}): Clue => ({ kind, provider, people: "", specialty: "", what: "", date: null, end_date: null, document_id: "chart", filename: "chart.pdf", page: 1, quote: "words", ...more });
const fact = (kind: FinderFact["kind"], provider: string, date: string | null, more: Partial<FinderFact> = {}): FinderFact => ({ id: `f${(n += 1)}`, kind, provider, happened_on: date, amount: kind === "bill" ? "100.00" : null, counted: true, document_id: "chart", filename: "chart.pdf", page: 1, quote: "words", source: "ai", ...more });
const find = (facts: FinderFact[], clues: Clue[]) => findMissing({ facts, clues, incidentDate: LOSS });
const billed = (provider: string, date: string | null) => clue("service", provider, { date, document_id: "bill", filename: "bill.pdf" });
const asks = (items: MissingItem[]) => items.map((i) => [i.provider, i.dates, i.ask]);

test("a missing bill asks the provider for the dates no bill covers", () => {
  const chart = clue("chart", "Summit Orthopedics");
  assert.deepEqual(asks(find([fact("visit", "Summit Orthopedics", "2026-04-01")], [chart])), [["Summit Orthopedics", ["2026-04-01"], "An itemized bill for care on April 1, 2026"]]);
  const two = find([fact("visit", "Summit Orthopedics", "2026-04-01"), fact("visit", "Summit Orthopedics", "2026-06-10")], [chart]);
  assert.deepEqual(asks(two), [["Summit Orthopedics", ["2026-04-01", "2026-06-10"], "Itemized bills for care on April 1, 2026 and June 10, 2026"]]);
});

test("missing records ask for the days that were billed", () => {
  assert.deepEqual(asks(find([], [billed("Harbor Pain Center", "2026-05-05")])), [["Harbor Pain Center", ["2026-05-05"], "Records of care on May 5, 2026, including visit notes"]]);
  assert.deepEqual(asks(find([], [billed("Harbor Pain Center", null)])), [["Harbor Pain Center", [], "Records of the care that was billed, including visit notes"]]);
});

test("a provider another record names is asked for everything, bills included", () => {
  const chart = clue("chart", "Lakeside Physical Therapy");
  const visit = [fact("visit", "Lakeside Physical Therapy", "2026-03-24"), fact("bill", "Lakeside Physical Therapy", "2026-03-24")];
  const from = (c: Clue) => asks(find(visit, [chart, billed("Lakeside Physical Therapy", "2026-03-24"), c])).filter(([p]) => p !== "Lakeside Physical Therapy");
  assert.deepEqual(from(clue("care", "Gulf Coast Urgent Care", { date: "2026-04-20" })), [["Gulf Coast Urgent Care", ["2026-04-20"], "Records and itemized bills for all care, including care on April 20, 2026"]]);
  assert.deepEqual(from(clue("care", "", { people: "Dr. Omar Haddad; Dr. Lin Cho", specialty: "chiropractic" })), [["Dr. Omar Haddad", [], "Records and itemized bills for all care"]]);
  assert.deepEqual(from(clue("referral", "", { specialty: "neurology", date: "2026-03-24" })), [["", ["2026-03-24"], "Records and itemized bills for any visits after the referral on March 24, 2026. If there were none, a short note that says so"]]);
});

test("a result, a prescription and skipped pages each ask the right place", () => {
  const er = "Mercy General Hospital";
  const items = find(
    [fact("visit", er, LOSS)],
    [
      clue("chart", er),
      billed(er, LOSS),
      clue("test", "", { what: "CT of the head", date: LOSS }),
      clue("prescription", er, { what: "meloxicam 15 mg" }),
      ...["Page 1 of 6", "Page 2 of 6", "Page 5 of 6", "Page 6 of 6"].flatMap((text, i) => pageLabels(text).map((what) => clue("page", "", { what, page: i + 1 }))),
      clue("fill", "Corner Pharmacy", { what: "Flexeril 10 mg", document_id: "rx" }),
    ],
  );
  assert.deepEqual(asks(items), [
    [er, [LOSS], "The report for CT of the head, ordered on March 14, 2026"],
    ["Corner Pharmacy", [], "A list of prescriptions filled, including meloxicam"],
    [er, [LOSS], "Pages 3 and 4 of a 6-page record of care on March 14, 2026, which were missing from the earlier copy"],
  ]);
  assert.equal(find([], [clue("prescription", er, { what: "meloxicam 15 mg" })])[0].provider, "", "no pharmacy is named, so a person fills it in");
});

const line = (kind: MissingItem["kind"], provider: string, keys: string[], dates: string[] = []): MissingItem => ({ kind, title: `${kind} ${provider}`, why: "", keys, sources: [], provider, dates, ask: `${kind} for ${dates.join()}` });

test("three gaps from two providers make two letters", () => {
  const groups = groupLines([line("bill", "Summit Orthopedics", ["a"]), line("records", "Harbor Pain Center", ["b"]), line("result", "Summit Orthopaedics & Sports Medicine", ["c"])]);
  assert.deepEqual(groups.map((g) => [g.provider, g.lines.map((l) => l.kind)]), [["Summit Orthopedics", ["bill", "result"]], ["Harbor Pain Center", ["records"]]]);
});

test("lines that name nobody each get their own letter", () => {
  const groups = groupLines([line("referral", "", ["a"]), line("prescription", "", ["b"])]);
  assert.deepEqual(groups.map((g) => g.provider), ["", ""]);
});

test("two letters typed with the same name become one", () => {
  const to = (provider: string, address: string, ...lines: string[]) => ({ provider, address, lines });
  assert.deepEqual(joinLetters([to("Bay Neurology", "", "a"), to("Harbor", "x", "b"), to(" bay neurology ", "9 Bay St", "c"), to("", "", "d"), to("", "", "e")]), [
    to("Bay Neurology", "9 Bay St", "a", "c"),
    to("Harbor", "x", "b"),
    to("", "", "d"),
    to("", "", "e"),
  ]);
});

const none = { missing: [] as MissingItem[], notNeeded: new Set<string>(), covered: new Set<string>(), fresh: true };
const now = (item: RequestItem, more: Partial<typeof none>, provider = item.provider) => itemNow(item, provider, [item], { ...none, ...more });

test("an item is in once the gap it asked about has closed", () => {
  const bill = line("bill", "Summit Orthopedics", ["d1", "d2"], ["2026-04-01", "2026-06-10"]);
  const item = newItem(bill);
  assert.equal(now(item, { missing: [bill] }).state, "open");
  assert.equal(now(item, {}).state, "in");
  const some = now(item, { missing: [line("bill", "Summit Orthopedics", ["d2"], ["2026-06-10"])] });
  assert.deepEqual([some.state, some.left], ["part", "bill for 2026-06-10"]);
});

test("a gap that closes with no new file is not a reply", () => {
  const item = newItem(line("bill", "Summit Orthopedics", ["d1"], ["2026-04-01"]));
  assert.equal(now(item, { fresh: false }).state, "open");
  assert.equal(now(item, { fresh: false, covered: new Set(["d1"]) }).state, "in", "a person said a file covers it");
});

test("an item nobody needs any more is dropped, and a person's word stands", () => {
  const bill = line("bill", "Summit Orthopedics", ["d1"], ["2026-04-01"]);
  assert.equal(now(newItem(bill), { notNeeded: new Set(["d1"]) }).state, "dropped");
  assert.equal(now({ ...newItem(bill), state: "in", byHand: true }, { missing: [bill] }).state, "in");
  assert.equal(now({ ...newItem(bill), state: "in" }, { missing: [bill] }).state, "open", "the file was taken out again");
});

test("a reply with only the bill is part of what a new provider was asked for", () => {
  const item = newItem(line("gap", "Gulf Coast Urgent Care", ["who|gulf"], ["2026-04-20"]));
  const records = line("records", "Gulf Coast Urgent Care", ["records|gulf|2026-04-20"], ["2026-04-20"]);
  assert.deepEqual([now(item, { missing: [records] }).state, now(item, { missing: [records] }).left], ["part", "records for 2026-04-20"]);
  assert.equal(now(item, { missing: [line("records", "Harbor Pain Center", ["x"], ["2026-04-20"])] }).state, "in", "another provider's gap is not theirs");
  const nameless = newItem(line("referral", "", ["who|neurology"], ["2026-03-14"]));
  const bay = line("records", "Bay Neurology Group", ["records|bay|2026-04-30"], ["2026-04-30"]);
  assert.equal(now(nameless, { missing: [bay] }, "Bay Neurology Group").state, "part", "the name a person typed counts");
});

test("a gap that comes back under a new key is still open", () => {
  const item = newItem(line("bill", "Summit Orthopedics", ["bill|summit|2026-04-01"], ["2026-04-01"]));
  assert.equal(now(item, { missing: [line("bill", "Summit Orthopaedics & Sports Medicine", ["bill|sports summit|2026-04-01"], ["2026-04-01"])] }).state, "open");
  assert.equal(now(item, { missing: [line("bill", "Summit Orthopedics", ["bill|summit|2026-06-10"], ["2026-06-10"])] }).state, "in", "another day's bill is another gap");
});

test("a request's status follows its items", () => {
  const item = (state: RequestItem["state"]) => ({ ...newItem(line("bill", "Summit", ["a"])), state });
  const status = (from: Parameters<typeof statusNow>[0], ...states: RequestItem["state"][]) => statusNow(from, states.map(item));
  assert.equal(status("sent", "open", "open"), "sent");
  assert.equal(status("sent", "in", "open"), "part");
  assert.equal(status("sent", "part"), "part");
  assert.equal(status("sent", "in", "in"), "received");
  assert.equal(status("sent", "in", "dropped"), "received");
  assert.equal(status("sent", "dropped"), "sent", "dropping everything is not a reply");
  assert.equal(status("received", "open", "in"), "part");
  assert.equal(status("part", "open"), "sent");
  assert.equal(status("refused", "in", "open"), "refused");
  assert.equal(status("refused", "in"), "received");
  assert.equal(status("draft", "in"), "draft");
});
