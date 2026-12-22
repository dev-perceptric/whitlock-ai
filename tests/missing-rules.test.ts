// The fixed rules that find missing records, bills, results and pages. No database, no AI.
import { test } from "node:test";
import assert from "node:assert/strict";
import { findMissing, pageLabels, sameProvider, specialtyOf, type Clue, type FinderFact, type MissingItem } from "../lib/missing-records";

const LOSS = "2026-03-14";
let n = 0;
const clue = (kind: Clue["kind"], provider: string, more: Partial<Clue> = {}): Clue => ({ kind, provider, people: "", specialty: "", what: "", date: null, end_date: null, document_id: "chart", filename: "chart.pdf", page: 1, quote: "words", ...more });
const fact = (kind: FinderFact["kind"], provider: string, date: string | null, more: Partial<FinderFact> = {}): FinderFact => ({ id: `f${(n += 1)}`, kind, provider, happened_on: date, amount: kind === "bill" ? "100.00" : null, counted: true, document_id: "chart", filename: "chart.pdf", page: 1, quote: "words", source: "ai", ...more });
const find = (facts: FinderFact[], clues: Clue[]) => findMissing({ facts, clues, incidentDate: LOSS });
const kinds = (items: MissingItem[]) => items.map((i) => i.kind);
const bill = (provider: string, date: string | null, more: Partial<Clue> = {}) => clue("service", provider, { date, document_id: "bill", filename: "bill.pdf", ...more });

test("names of the same provider match, and different ones do not", () => {
  for (const [a, b] of [
    ["Mercy General Hospital, Inc.", "Mercy General Hospital - Emergency Department"],
    ["Summit Orthopaedics & Sports Medicine", "Summit Orthopedics"],
    ["Dr. Anita Rao, MD", "A. Rao"],
    ["Lakeside PT", "Lakeside Physical Therapy, LLC"],
    ["ST MARYS REG MED CTR", "St. Mary's Regional Medical Center"],
    ["Alder Co. EMS", "Alder County Emergency Medical Services"],
    ["Pine Grove Ortho Assoc", "Pine Grove Orthopaedics & Sports Medicine, Inc."],
    ["Tidewater Comm Hosp Emerg Dept", "Tidewater Community Hospital"],
    ["Fern Hill Phys Ther Svcs", "Fern Hill Physical Therapy"],
    ["PGOSM, LLC", "Pine Grove Orthopaedics & Sports Medicine"],
    ["ACEMS", "Alder County Emergency Medical Services"],
    ["SMRMC ED", "St. Mary's Regional Medical Center"],
    ["Birchwood Diag Ptnrs", "Birchwood Open Imaging"],
    ["Osprey Neurodiag", "Osprey Neurodiagnostic Laboratory"],
    ["OSPREY COVE SPINE", "Osprey Cove Spine & Pain"],
  ]) assert.ok(sameProvider(a, b), `${a} = ${b}`);
  for (const [a, b] of [
    ["Lakeside Physical Therapy", "Lakeside Imaging"],
    ["Mercy General Hospital", "Mercy Urgent Care"],
    ["Harbor Orthopedics", "Summit Orthopedics"],
    ["Alder County EMS", "Alder County Medical Center"],
    ["Smith & Co. Imaging", "Jones & Co. Imaging"],
    ["PGOSM, LLC", "Harbor Orthopedics & Sports Medicine"],
    ["Harbor Orthopedics", "Harbor Pain Center"],
    ["Rao", "River Avenue Orthopedics"],
    ["", ""],
  ]) assert.ok(!sameProvider(a, b), `${a} is not ${b}`);
});

test("a specialty is read from a provider's name", () => {
  assert.equal(specialtyOf("Lakeside PT"), "physical therapy");
  assert.equal(specialtyOf("Summit Orthopaedics"), "orthopedics");
  assert.equal(specialtyOf("County EMS"), "ambulance");
  assert.equal(specialtyOf("Alder County Emergency Medical Services"), "ambulance");
  assert.equal(specialtyOf("Mercy General Hospital"), "hospital");
  assert.equal(specialtyOf("Dr. Rao"), "");
});

test("a visit no bill covers is missing its bill, and the line points to the page", () => {
  const items = find([fact("visit", "Mercy General Hospital", LOSS, { page: 14 })], [clue("chart", "Mercy General Hospital")]);
  assert.deepEqual(kinds(items), ["bill"]);
  assert.match(items[0].title, /No bill from Mercy General Hospital/);
  assert.match(items[0].why, /Mar 14, 2026/);
  assert.equal(items[0].sources[0].page, 14);
});

test("a bill covers its visit by date, by a range of dates, or a day or two later", () => {
  const visit = fact("visit", "Lakeside Physical Therapy", "2026-03-24");
  const chart = clue("chart", "Lakeside Physical Therapy");
  const covers = (b: Clue) => assert.deepEqual(find([visit], [chart, b]), []);
  covers(bill("Lakeside PT", "2026-03-24"));
  covers(bill("Lakeside PT", "2026-03-20", { end_date: "2026-04-20" }));
  covers(bill("Lakeside PT", "2026-03-25"));
  covers(bill("Lakeside PT", null));
  assert.deepEqual(kinds(find([visit], [chart, bill("Harbor PT", "2026-03-24")])), ["bill", "records"]);
});

test("a bill for one therapy visit does not hide the next visit two days later", () => {
  const P = "Lakeside Physical Therapy";
  const items = find([fact("visit", P, "2026-03-24"), fact("visit", P, "2026-03-26")], [clue("chart", P), bill(P, "2026-03-24")]);
  assert.deepEqual(items.map((i) => [i.kind, i.keys.length]), [["bill", 1]]);
  assert.match(items[0].why, /Mar 26, 2026/);
});

test("visits with no bill from one provider share a line, with a key for each date", () => {
  const P = "Lakeside Physical Therapy";
  const items = find(["2026-03-24", "2026-04-07", "2026-05-20"].map((d) => fact("visit", P, d)), [clue("chart", P)]);
  assert.equal(items.length, 1);
  assert.equal(items[0].keys.length, 3);
  assert.match(items[0].why, /3 visits/);
});

test("a bill with no record of the visit is missing its records", () => {
  const items = find([], [bill("Harbor Pain Center", "2026-05-02")]);
  assert.deepEqual(kinds(items), ["records"]);
  assert.match(items[0].title, /No records from Harbor Pain Center/);
});

test("bills that never come with a visit note raise nothing", () => {
  assert.deepEqual(find([], [bill("Corner Pharmacy", "2026-05-02"), bill("Ace Medical Supply", "2026-05-02")]), []);
});

test("an emergency doctor's separate bill is covered by the hospital's records", () => {
  const facts = [fact("visit", "Mercy General Hospital", LOSS)];
  const own = [clue("chart", "Mercy General Hospital"), bill("Mercy General Hospital", LOSS)];
  assert.deepEqual(find(facts, [...own, bill("Bayview Emergency Physicians", LOSS), bill("Tri-County Radiology Associates", LOSS)]), []);
});

test("an imaging bill is covered by the report, whoever wrote it", () => {
  assert.deepEqual(find([], [bill("Bayview Imaging", "2026-04-02"), clue("result", "Tri-County Radiologists", { what: "MRI lumbar spine", date: "2026-04-03" })]), []);
});

test("a provider named in someone else's record, with no records of their own, is missing", () => {
  const items = find([], [clue("chart", "Lakeside PT"), clue("care", "Dr. Omar Haddad", { specialty: "chiropractic", page: 3 })]);
  assert.deepEqual(kinds(items), ["provider"]);
  assert.match(items[0].title, /Omar Haddad/);
});

test("a doctor who works at a clinic in the file is not missing", () => {
  assert.deepEqual(find([], [clue("chart", "Summit Orthopedics", { people: "Anita Rao, MD; Joel Park, PA-C" }), clue("care", "Dr. Rao")]), []);
});

test("a dated visit that only another record mentions is missing, even when that provider's other records are here", () => {
  const P = "Summit Orthopedics";
  const own = [clue("chart", P, { document_id: "ortho" }), bill(P, "2026-04-01")];
  const facts = [fact("visit", P, "2026-04-01", { document_id: "ortho" })];
  const items = find(facts, [...own, clue("care", P, { date: "2026-05-02" })]);
  assert.deepEqual(kinds(items), ["provider"]);
  assert.match(items[0].why, /May 2, 2026/);
  assert.deepEqual(find(facts, [...own, clue("care", P, { date: "2026-04-02" }), clue("care", P)]), [], "the same visit, dated a day out or not at all");
});

test("a visit another record only mentions is not a visit with records", () => {
  const items = find([fact("visit", "Harbor Urgent Care", "2026-04-20")], [clue("chart", "Lakeside PT")]);
  assert.deepEqual(kinds(items), ["provider"]);
});

test("care elsewhere during a gap in treatment is named as such", () => {
  const P = "Lakeside Physical Therapy";
  const facts = ["2026-03-20", "2026-06-01"].map((d) => fact("visit", P, d));
  const items = find(facts, [clue("chart", P), bill(P, "2026-03-20", { end_date: "2026-06-01" }), clue("care", "an urgent care in Tampa", { date: "2026-04-20" })]);
  assert.deepEqual(kinds(items), ["gap"]);
  assert.match(items[0].why, /gap in care/);
});

test("care before the accident is left alone", () => {
  const facts = [fact("visit", "Dr. Old", "2025-01-10")];
  assert.deepEqual(find(facts, [clue("chart", "Dr. Old"), bill("Dr. Older", "2025-02-01"), clue("care", "Dr. Oldest", { date: "2024-02-01" }), clue("referral", "Dr. Elder", { date: "2025-01-10" })]), []);
});

test("a referral with no follow-up is missing, and one followed up under another name is not", () => {
  const sent = clue("referral", "", { specialty: "neurology", date: LOSS });
  assert.deepEqual(kinds(find([], [sent])), ["referral"]);
  assert.deepEqual(find([], [sent, clue("chart", "Bay Neurology Group", { document_id: "neuro" })]), []);
  assert.deepEqual(find([], [clue("referral", "Harbor Orthopedics", { date: LOSS }), clue("chart", "Summit Orthopedics", { document_id: "o" })]), [], "the client chose another orthopedist");
});

test("a referral to another practice of the same kind is not closed by the one that sent it", () => {
  const P = "Pine Grove Orthopedics";
  const seen = ["2026-03-20", "2026-05-10"].map((d) => fact("visit", P, d));
  const own = [clue("chart", P), bill(P, "2026-03-20"), bill(P, "2026-05-10")];
  const sent = clue("referral", "Bayview Hand Center", { specialty: "orthopedics", date: "2026-04-15" });
  assert.deepEqual(kinds(find(seen, [...own, sent])), ["referral"]);
  const other = [clue("chart", "Harbor Orthopedics", { document_id: "harbor" }), bill("Harbor Orthopedics", "2026-04-28")];
  assert.deepEqual(find([...seen, fact("visit", "Harbor Orthopedics", "2026-04-28", { document_id: "harbor" })], [...own, sent, ...other]), [], "someone new of that kind, seen after the referral, closes it");
});

test("care somewhere with no name is matched by its date, exact or rough", () => {
  const U = "Walnut Urgent Care";
  const P = "Lakeside Physical Therapy";
  const facts = [fact("visit", U, "2026-03-20", { document_id: "urgent" }), fact("visit", P, "2026-04-01"), fact("visit", P, "2026-06-01")];
  const own = [clue("chart", U, { document_id: "urgent" }), clue("chart", P), bill(U, "2026-03-20"), bill(P, "2026-04-01"), bill(P, "2026-06-01")];
  const walkIn = (date: string | null, end_date: string | null = null) => find(facts, [...own, clue("care", "", { specialty: "urgent care", date, end_date })]);
  assert.deepEqual(walkIn(null), []);
  assert.deepEqual(walkIn("2026-03-19"), []);
  assert.deepEqual(walkIn("2026-03-01", "2026-03-31"), []);
  const items = walkIn("2026-05-01", "2026-05-31");
  assert.deepEqual(kinds(items), ["gap"]);
  assert.match(items[0].why, /between May 1, 2026 and May 31, 2026/);
});

test("one referral named twice, and also mentioned as care, is one line", () => {
  const items = find([], [clue("referral", "Dr. Kim", { specialty: "neurology", date: LOSS }), clue("referral", "", { specialty: "neurology", date: "2026-04-01" }), clue("care", "Dr. Kim", { specialty: "neurology" })]);
  assert.equal(items.length, 1);
});

test("a test with no result is missing, and the right result closes it", () => {
  const order = clue("test", "Summit Orthopedics", { what: "MRI of the left knee", date: "2026-04-01" });
  const result = (what: string, date: string | null) => clue("result", "Bayview Imaging", { what, date });
  assert.deepEqual(kinds(find([], [order])), ["result"]);
  assert.deepEqual(find([], [order, result("MRI left knee without contrast", "2026-04-09")]), []);
  assert.deepEqual(find([], [order, result("Magnetic resonance imaging, knee", null)]), []);
  assert.equal(find([], [order, result("MRI lumbar spine", "2026-04-09")]).length, 1, "another body part");
  assert.equal(find([], [order, result("X-ray left knee", "2026-04-09")]).length, 1, "another kind of test");
  assert.equal(find([], [order, result("MRI left knee", "2026-03-20")]).length, 1, "done before it was ordered");
  assert.equal(find([], [order, result("MRI right knee", "2026-04-09")]).length, 1, "the other side");
});

test("a repeat of a test needs its own result", () => {
  const order = (date: string | null) => clue("test", "Summit Orthopedics", { what: "X-ray of the left wrist", date });
  const result = (date: string | null) => clue("result", "Bayview Imaging", { what: "Left wrist x-ray", date });
  const items = find([], [order(LOSS), result(LOSS), order("2026-03-21")]);
  assert.deepEqual(kinds(items), ["result"]);
  assert.match(items[0].why, /ordered again on Mar 21, 2026/);
  assert.deepEqual(find([], [order(LOSS), result(LOSS), order("2026-03-21"), result("2026-03-24")]), []);
  assert.deepEqual(find([], [order(LOSS), order("2026-03-21"), result("2026-03-24")]), [], "one scan, ordered twice before it was done");
  assert.deepEqual(find([], [order(LOSS), result(null), order("2026-03-21")]), [], "a result with no date gets the benefit of the doubt");
  assert.deepEqual(find([], [order(LOSS), result(LOSS), order(null)]), [], "so does an order with no date");
  const both = find([], [order(LOSS), order("2026-03-21")]);
  assert.deepEqual([both.length, both[0].keys.length], [1, 2]);
  const settled = new Set(find([], [order(LOSS)])[0].keys);
  assert.equal(findMissing({ facts: [], clues: [order(LOSS), order("2026-03-21")], incidentDate: LOSS, answered: settled }).length, 1, "settling the first does not hide the repeat");
});

test("a surgeon who works at a clinic and a hospital does not make them one provider", () => {
  const [H, C] = ["Tidewater Hospital", "Pine Grove Orthopedics & Sports Medicine"];
  const clues = [
    clue("chart", H, { people: "Ana Ruiz, MD; T. Bell, RN", document_id: "hospital" }),
    clue("chart", C, { people: "Ana Ruiz, M.D.", document_id: "clinic" }),
    bill(H, "2026-04-20"),
    bill("PGOSM, LLC", "2026-04-02", { document_id: "ledger" }),
    bill("PGOSM, LLC", "2026-04-20", { document_id: "ledger" }),
  ];
  const facts = [fact("visit", H, "2026-04-20", { document_id: "hospital" }), fact("visit", C, "2026-04-02", { document_id: "clinic" })];
  assert.deepEqual(find(facts, clues), [], "the surgeon's own bill is covered by the hospital's record of the surgery");
  const items = find([...facts, fact("visit", C, "2026-05-06", { document_id: "clinic" })], clues);
  assert.deepEqual(items.map((i) => i.title), [`No bill from ${C}`]);
  assert.match(items[0].why, /a visit on May 6, 2026/);
  assert.deepEqual(find([...facts, fact("visit", "Dr. Ruiz", "2026-05-06", { document_id: "clinic" })], clues).map((i) => i.title), [`No bill from ${C}`], "a visit under the doctor's name belongs to the chart it is in");
});

test("a health plan's list of claims is not the provider's own bill", () => {
  const P = "Lakeside Physical Therapy";
  const plan = { document_id: "plan", filename: "plan.pdf" };
  const facts = [fact("visit", P, "2026-03-24"), fact("bill", "Lakeside PT", "2026-03-24", plan)];
  const clues = [clue("chart", P), clue("care", "Lakeside PT", { date: "2026-03-24", ...plan })];
  assert.deepEqual(kinds(find(facts, clues)), ["bill"]);
  assert.deepEqual(find([...facts, fact("bill", P, "2026-03-24", { document_id: "own" })], clues), []);
});

test("care on the same day, at the same kind of place, is the same visit under another name", () => {
  const facts = [fact("visit", "Alder County Ambulance District", LOSS, { document_id: "run" }), fact("visit", "Tidewater Hospital", LOSS)];
  const own = [clue("chart", "Alder County Ambulance District", { document_id: "run" }), clue("chart", "Tidewater Hospital"), bill("Alder County Ambulance District", LOSS), bill("Tidewater Hospital", LOSS)];
  const care = (provider: string, specialty: string, date: string, end_date: string | null = null) => clue("care", provider, { specialty, date, end_date, document_id: "plan" });
  assert.deepEqual(find(facts, [...own, care("Medic 12", "ambulance", LOSS), care("Bayfront Health Billing", "hospital", LOSS, "2026-03-16")]), []);
  assert.deepEqual(kinds(find(facts, [...own, care("Bayfront Health Billing", "hospital", "2026-04-20")])), ["provider"], "another day is another visit");
});

test("a clinic that bills under its billing company's name is one provider", () => {
  const [P, B] = ["Tern Island Orthopaedics", "NHSP LLC (Northern Hand and Spine Partners)"];
  const days = ["2026-03-20", "2026-04-10", "2026-05-08"];
  const visit = (d: string, provider = P, document_id = "ortho") => fact("visit", provider, d, { document_id });
  const chart = clue("chart", P, { document_id: "ortho", specialty: "orthopedics" });
  const bills = [...days, "2026-04-24"].map((d) => bill(B, d, { specialty: "orthopedics" }));
  const [item, ...rest] = find(days.map((d) => visit(d)), [chart, ...bills, clue("care", "NHSP LLC", { date: days[0], document_id: "plan" })]);
  assert.deepEqual(rest, []);
  assert.equal(item.title, `No records from ${P}`);
  assert.match(item.why, /on Apr 24, 2026, and/);
  const pt = clue("chart", "Lakeside Physical Therapy", { document_id: "pt" });
  assert.deepEqual(kinds(find(days.map((d) => visit(d, "Lakeside Physical Therapy", "pt")), [pt, ...bills])), ["bill", "records"], "another kind of care on the same days");
  assert.deepEqual(kinds(find([visit(days[0])], [chart, bills[0]])), ["bill", "records"], "one shared day is not enough");
});

test("a charge line read as a visit is not a record of the visit", () => {
  const P = "Osprey Pain Center";
  const line = "04/20/2026 62323 Epidural injection 1385.00";
  const clues = [clue("chart", P), bill(P, "2026-04-02", { document_id: "chart", page: 4 }), bill(P, "2026-04-20", { document_id: "chart", page: 4, quote: line })];
  const note = fact("visit", P, "2026-04-02");
  const [item, ...rest] = find([note, fact("visit", P, "2026-04-20", { page: 4, quote: "04/20/2026  62323 Epidural injection" })], clues);
  assert.deepEqual([item.kind, rest], ["records", []]);
  assert.deepEqual(find([note, fact("visit", P, "2026-04-20", { page: 2, quote: "Procedure note" })], clues), []);
});

test("a procedure in a clinic's own chart covers the clinic's bill, wherever it was done", () => {
  const P = "Osprey Pain Center";
  const facts = [fact("visit", "Bayside Surgery Center", "2026-04-20", { document_id: "pain" }), fact("visit", P, "2026-04-02", { document_id: "pain" })];
  const clues = [clue("chart", P, { document_id: "pain", specialty: "pain management" }), bill(P, "2026-04-02"), bill(P, "2026-04-20"), bill("Bayside Surgery Center LLC", "2026-04-20")];
  assert.deepEqual(find(facts, clues), []);
  const PT = "Lakeside Physical Therapy";
  const therapy = [clue("chart", PT, { document_id: "pt" }), bill(PT, "2026-05-01"), bill("Bayside Surgery Center LLC", "2026-04-20")];
  const told = [fact("visit", PT, "2026-05-01", { document_id: "pt" }), fact("visit", "Bayside Surgery Center", "2026-04-20", { document_id: "pt" })];
  assert.deepEqual(kinds(find(told, therapy)), ["records"], "a therapist who only mentions the surgery does not have its records");
  assert.ok(sameProvider("Osprey Surgery Center LLC", "Osprey Spine & Pain Center"), "a clinic's own surgery center");
});

test("a brand name matches the plain name the pharmacy prints", () => {
  for (const [brand, plain] of [["Pamelor 25 mg", "NORTRIPTYLINE HCL 25MG CAP"], ["Keflex 500 mg", "cephalexin 500mg"], ["Dilaudid", "hydromorphone 2 mg"], ["Vistaril", "hydroxyzine pamoate"], ["Lioresal", "baclofen"]])
    assert.deepEqual(find([], [clue("prescription", "", { what: brand }), clue("fill", "", { what: plain })]), [], brand);
});

test("mentions too vague to ask anyone for are left out", () => {
  const own = [fact("visit", "Lakeside Physical Therapy", LOSS), fact("bill", "Lakeside Physical Therapy", LOSS)];
  const chart = clue("chart", "Lakeside Physical Therapy", { document_id: "chart" });
  const vague = [clue("care", "", { specialty: "equipment" }), clue("care", "Dr. V"), clue("care", "Lakeside", { specialty: "occupational therapy" })];
  assert.deepEqual(find([...own, fact("visit", "Dr. Selden", null, { document_id: "er" })], [chart, ...vague]), [], "an old visit with no date is history");
  const drugs = [clue("chart", "Corner Pharmacy", { document_id: "rx" }), bill("Corner Pharmacy", "2026-03-15"), clue("care", "Corner Pharmacy", { date: "2026-05-01", end_date: "2026-05-09" })];
  assert.deepEqual(find(own, [chart, ...drugs]), [], "a pharmacy has no visits to match");
  assert.deepEqual(find([], [clue("prescription", "", { what: "narcotic pain medicine" })]), []);
});

test("a hospital's bill for another visit does not stand in for a scan report", () => {
  const H = "Tidewater Hospital";
  const clues = [clue("chart", H, { specialty: "radiology" }), clue("test", "Dr. Rao", { what: "MRI of the left knee", date: "2026-04-01" })];
  const seen = fact("visit", H, LOSS);
  const charge = (specialty: string) => [bill(H, LOSS), bill(H, "2026-05-20", { specialty })];
  assert.deepEqual(kinds(find([seen], [...clues, ...charge("emergency")])), ["records", "result"]);
  assert.deepEqual(kinds(find([seen], [...clues, ...charge("radiology")])), ["records"], "the scan's own bill already says the report is missing");
});

test("a bill with no record links to every page that shows the charge", () => {
  const P = "Harbor Pain Center";
  const items = find([], [bill(P, "2026-05-02"), bill(P, "2026-05-02", { document_id: "plan", filename: "plan.pdf", page: 2 })]);
  assert.deepEqual([items.length, items[0].keys.length], [1, 1]);
  assert.deepEqual(items[0].sources.map((s) => s.filename), ["bill.pdf", "plan.pdf"]);
});

test("a prescription with no pharmacy record is missing, and brand names match", () => {
  const rx = (what: string) => clue("prescription", "Dr. Rao", { what, date: LOSS });
  const fill = (what: string) => clue("fill", "Corner Pharmacy", { what });
  assert.deepEqual(find([], [rx("cyclobenzaprine 10 mg"), fill("Flexeril 10mg tab #30")]), []);
  const items = find([], [rx("cyclobenzaprine 10 mg"), rx("Meloxicam"), rx("meloxicam 15 mg"), fill("Cyclobenzaprine HCl")]);
  assert.deepEqual([kinds(items), items[0].keys.length], [["prescription"], 1]);
  assert.match(items[0].title, /meloxicam/i);
  assert.deepEqual(find([], [rx("ergocalciferol 50,000 units"), fill("VITAMIN D2 50,000 UNIT CAP")]), []);
  assert.deepEqual(find([], [rx("Tylenol 500 mg"), fill("APAP 500MG TAB")]), []);
});

test("page labels are read from headers and footers", () => {
  assert.deepEqual(pageLabels("Mercy General\nPage 3 of 9\nNote"), ["3 of 9"]);
  assert.deepEqual(pageLabels("Pg. 4/12"), ["4 of 12"]);
  assert.deepEqual(pageLabels("Notes\n- 2 of 5 -"), ["2 of 5"]);
  assert.deepEqual(pageLabels("Page 7"), ["7"]);
  assert.deepEqual(pageLabels("Pain is 5 of 10 today. See page 7 for the plan. Seen 3/9."), []);
  assert.deepEqual(pageLabels("Page 9 of 3"), []);
});

const pages = (labels: string[], doc = "er") => labels.flatMap((what, i) => (what ? [clue("page", "", { what, page: i + 1, document_id: doc, filename: `${doc}.pdf` })] : []));
const pageItems = (clues: Clue[]) => find([], clues).filter((i) => i.kind === "pages").map((i) => i.title);

test("skipped page numbers are missing", () => {
  assert.deepEqual(pageItems(pages(["1 of 9", "2 of 9", "3 of 9", "6 of 9", "7 of 9", "8 of 9", "9 of 9"])), ["Pages 4 and 5 are missing from er.pdf"]);
  assert.deepEqual(pageItems(pages(["1 of 3", "2 of 3"])), ["Page 3 is missing from er.pdf"]);
  assert.deepEqual(pageItems(pages(["1", "2", "5"])), ["Pages 3 and 4 are missing from er.pdf"]);
});

test("complete sets, and a page whose number was not printed, are left alone", () => {
  assert.deepEqual(pageItems(pages(["1 of 2", "2 of 2", "1 of 2", "2 of 2"])), []);
  assert.deepEqual(pageItems(pages(["1 of 4", "", "3 of 4", "4 of 4"])), []);
  assert.deepEqual(pageItems(pages(["", "2 of 3", "3 of 3"])), []);
});

test("missing pages that arrive in another file close the line", () => {
  const er = pages(["1 of 5", "2 of 5", "5 of 5"]);
  assert.equal(pageItems(er).length, 1);
  assert.deepEqual(pageItems([...er, ...pages(["3 of 5", "4 of 5"], "rest")]), []);
  assert.equal(pageItems([...er, ...pages(["1 of 5", "2 of 5", "3 of 5", "4 of 5", "5 of 5"], "other")]).length, 1, "a complete set is another record");
});

test("a key stays the same when a provider's name is written another way", () => {
  const keys = (p: string) => find([fact("visit", p, LOSS)], [clue("chart", p)])[0].keys;
  assert.deepEqual(keys("Mercy General Hospital, Inc."), keys("The Mercy General Hospital"));
});

test("what a person has settled is left out, and a new visit still shows", () => {
  const P = "Lakeside Physical Therapy";
  const visits = [fact("visit", P, "2026-03-24"), fact("visit", P, "2026-04-07")];
  const input = { clues: [clue("chart", P)], incidentDate: LOSS };
  const answered = new Set(findMissing({ ...input, facts: visits.slice(0, 1) })[0].keys);
  assert.deepEqual(findMissing({ ...input, facts: visits.slice(0, 1), answered }), []);
  assert.match(findMissing({ ...input, facts: visits, answered })[0].why, /a visit on Apr 7, 2026/);
});

test("facts a person added count as records", () => {
  const visit = fact("visit", "Dr. Rao", LOSS, { source: "person", document_id: null, filename: null, page: null, quote: "" });
  assert.deepEqual(kinds(find([visit], [])), ["bill"]);
  assert.deepEqual(find([visit, fact("bill", "Dr. Rao", LOSS, { source: "person", document_id: null })], []), []);
});
