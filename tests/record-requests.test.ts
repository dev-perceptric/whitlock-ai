// Records requests from missing line to reply: one letter per provider, what a new file closes,
// reminders, the second letter, and who may see them. Runs in demo mode, with made-up records.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
delete process.env.ANTHROPIC_API_KEY;

const [orgA, orgB, lee, sam, viewer, walled, outsider] = Array.from({ length: 7 }, () => randomUUID());
const [BAD_REQUEST, NOT_FOUND, CONFLICT] = [400, 404, 409];
const FIXTURES = path.join(process.cwd(), "tests", "fixtures", "missing");

type Lib = {
  db: typeof import("../lib/db");
  facts: typeof import("../lib/facts");
  jobs: typeof import("../lib/jobs");
  injury: typeof import("../lib/injury");
  answers: typeof import("../lib/record-answers");
  requests: typeof import("../lib/record-requests");
  alerts: typeof import("../lib/request-alerts");
  dates: typeof import("../lib/date-alerts");
  docx: typeof import("../lib/request-docx");
  vaults: typeof import("../lib/vaults");
  data: typeof import("../lib/data-controls");
};
let lib: Lib;
const inA = <T>(fn: (db: import("../lib/db").Db) => Promise<T>) => lib.db.withOrg(orgA, fn);

async function fails(p: Promise<unknown>, status: number, says = /./): Promise<void> {
  await assert.rejects(p, (err: Error & { status?: number }) => err.status === status && says.test(err.message));
}

async function newCase(name: string): Promise<{ matter: string; vault: string }> {
  return inA(async (db) => {
    const matter = (await db.query<{ id: string }>("INSERT INTO matters (org_id, name, client, created_by) VALUES ($1, $2, 'Dana Reyes', $3) RETURNING id", [orgA, name, lee])).rows[0].id;
    await db.query("INSERT INTO matter_members (org_id, matter_id, user_id, role) VALUES ($1, $2, $3, 'lead'), ($1, $2, $4, 'member')", [orgA, matter, lee, sam]);
    await db.query("INSERT INTO walls (org_id, matter_id, user_id, added_by) VALUES ($1, $2, $3, $4)", [orgA, matter, walled, lee]);
    const c = await lib.injury.startInjuryCase(db, orgA, lee, matter);
    await lib.injury.saveInjuryCase(db, orgA, lee, matter, { incident_date: "2026-03-14" });
    return { matter, vault: c.vault_id as string };
  });
}

async function addText(vaultId: string, filename: string, text: string): Promise<string> {
  const r = await lib.vaults.ingestBuffer({ orgId: orgA, userId: lee, vaultId, filename, data: Buffer.from(text, "utf8") });
  assert.ok(r.ok && r.documentId, r.error);
  return r.documentId;
}
const addFixture = (vault: string, name: string) => addText(vault, name, fs.readFileSync(path.join(FIXTURES, name), "utf8").replaceAll("\f", "\n"));

/** Press "Read new files", and let the background job do the reading. */
async function read(vault: string): Promise<void> {
  const run = await inA((db) => lib.facts.startFacts(db, orgA, lee, vault));
  await lib.jobs.drainJobs();
  const r = await inA((db) => db.query<{ status: string }>("SELECT status FROM fact_runs WHERE id = $1", [run]));
  assert.equal(r.rows[0].status, "done");
}

const PAIN_NOTE = "Provider: Harbor Pain Center\n05/05/2026 Trigger point injection given in the neck.";
const PAIN = /No records from Harbor Pain Center/;
const KNEE = /No result for MRI of the left knee/;
const ORTHO_BILL = /No bill from Summit/;

async function records(matter: string, who = sam) {
  const { view } = await inA((db) => lib.injury.injuryView(db, who, matter));
  assert.ok(view?.records);
  return view.records;
}
const requests = async (matter: string) => (await records(matter)).requests;
const about = async (matter: string, provider: RegExp) => {
  const r = (await requests(matter)).find((x) => provider.test(x.provider));
  assert.ok(r, `a request to ${provider}`);
  return r;
};
async function keysOf(matter: string, ...titles: RegExp[]): Promise<string[]> {
  const { missing } = await records(matter);
  return titles.map((re) => {
    const line = missing.find((m) => re.test(m.title));
    assert.ok(line, `${re} is on the list`);
    return line.keys[0];
  });
}
type Letter = { provider: string; address?: string; lines: string[] };
const DETAILS = { kind: "firm", patient: "Dana Reyes", born_on: "1988-05-04", care_from: "2026-03-14", care_to: "", reply_to: "Reyes Law Group\n1 Court Square", signer: "Sam Lee" };
const ask = (matter: string, letters: Letter[], more: Record<string, unknown> = {}, who = sam) => inA((db) => lib.requests.createRequests(db, orgA, who, matter, { ...DETAILS, letters, ...more }));
const change = async (id: string, body: Record<string, unknown>, who = sam) => {
  const revision = (await inA((db) => db.query<{ revision: number }>("SELECT revision FROM record_requests WHERE id = $1", [id]))).rows[0]?.revision;
  return inA((db) => lib.requests.changeRequest(db, orgA, who, id, { revision, ...body }));
};

/** A case with the pain clinic's bill and the orthopedist's notes: three gaps at two providers. */
async function threeGaps(name: string) {
  const { matter, vault } = await newCase(name);
  await addFixture(vault, "pain-bill.txt");
  await addFixture(vault, "ortho-notes.txt");
  await read(vault);
  const [pain, knee, bill] = await keysOf(matter, PAIN, KNEE, ORTHO_BILL);
  return { matter, vault, pain, knee, bill };
}
/** The same, with both letters written, and sent on a day. */
async function sent(name: string, on = "2026-06-20", due = "2026-07-20") {
  const c = await threeGaps(name);
  const ids = await ask(c.matter, [
    { provider: "Harbor Pain Center", address: "5 Harbor Way", lines: [c.pain] },
    { provider: "Summit Orthopaedics & Sports Medicine", lines: [c.knee, c.bill] },
  ]);
  for (const id of ids) await change(id, { action: "sent", on, due });
  return { ...c, painId: ids[0], orthoId: ids[1] };
}

before(async () => {
  if (!url) return;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  lib = {
    db: await import("../lib/db"),
    facts: await import("../lib/facts"),
    jobs: await import("../lib/jobs"),
    injury: await import("../lib/injury"),
    answers: await import("../lib/record-answers"),
    requests: await import("../lib/record-requests"),
    alerts: await import("../lib/request-alerts"),
    dates: await import("../lib/date-alerts"),
    docx: await import("../lib/request-docx"),
    vaults: await import("../lib/vaults"),
    data: await import("../lib/data-controls"),
  };
  await import("../lib/job-handlers");
  await lib.db.query("INSERT INTO organizations (id, name) VALUES ($1, 'Request firm A'), ($2, 'Request firm B')", [orgA, orgB]);
  const people: [string, string, string, string][] = [
    [lee, "Lee", orgA, "owner"],
    [sam, "Sam", orgA, "member"],
    [viewer, "Vi", orgA, "member"],
    [walled, "Wall", orgA, "admin"],
    [outsider, "Out", orgB, "owner"],
  ];
  for (const [id, name, org, role] of people) {
    await lib.db.query("INSERT INTO users (id, email, name, password_hash) VALUES ($1::uuid, $1::text || '@example.com', $2, 'x')", [id, name]);
    await lib.db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, $3)", [org, id, role]);
  }
});

after(async () => {
  if (!url) return;
  await lib.db.withTx(async (db) => {
    await db.query("SELECT set_config('app.purge', 'on', true)");
    await db.query("DELETE FROM organizations WHERE id = ANY($1::uuid[])", [[orgA, orgB]]);
  });
  await lib.db.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [[lee, sam, viewer, walled, outsider]]);
  await lib.db.getPool().end();
});

test("three gaps from two providers make two letters, and reading the reply marks the right one received", opts, async () => {
  const { matter, vault } = await sent("Two letters");
  const two = await requests(matter);
  assert.deepEqual(two.map((r) => [r.provider, r.items.length, r.status, r.due_on]).sort(), [
    ["Harbor Pain Center", 1, "sent", "2026-07-20"],
    ["Summit Orthopaedics & Sports Medicine", 2, "sent", "2026-07-20"],
  ]);

  await addText(vault, "harbor-reply.txt", PAIN_NOTE);
  assert.equal((await about(matter, /Harbor/)).status, "sent", "adding the file is not enough, it has to be read");
  await read(vault);
  assert.equal((await about(matter, /Harbor/)).status, "received");
  assert.equal((await about(matter, /Summit/)).status, "sent", "the other provider still owes both");

  await addText(vault, "knee.txt", "Facility: Bayview Imaging\nMRI of the left knee. Impression: no tear.");
  await read(vault);
  const ortho = await about(matter, /Summit/);
  assert.deepEqual([ortho.status, ortho.items.map((i) => i.state).sort()], ["part", ["in", "open"]]);
});

test("the team hears when records arrive", opts, async () => {
  const { matter, vault } = await sent("Bell");
  await addText(vault, "harbor-reply.txt", PAIN_NOTE);
  await read(vault);
  const bell = (who: string) => inA(async (db) => (await db.query<{ title: string; link: string }>("SELECT title, link FROM notifications WHERE user_id = $1 AND kind = 'records' AND starts_with(link, $2)", [who, `/matters/${matter}`])).rows);
  assert.deepEqual(await bell(sam), [{ title: "Records received: Bell", link: `/matters/${matter}?tab=requests` }]);
  assert.equal((await bell(lee)).length, 1);
  assert.equal((await bell(walled)).length, 0);
  await read(vault).catch(() => undefined);
  assert.equal((await bell(sam)).length, 1, "the same news is not sent twice");
});

test("a request says no when something is missing, wrong or already asked for", opts, async () => {
  const { matter, pain, knee } = await threeGaps("Checks");
  const one = [{ provider: "Harbor Pain Center", lines: [pain] }];
  await fails(ask(matter, []), BAD_REQUEST, /Pick at least one/);
  await fails(ask(matter, [{ provider: "Harbor", lines: [] }]), BAD_REQUEST, /Pick at least one/);
  await fails(ask(matter, [{ provider: " ", lines: [pain] }]), BAD_REQUEST, /provider/i);
  await fails(ask(matter, one, { patient: "" }), BAD_REQUEST, /Patient/);
  await fails(ask(matter, one, { kind: "robot" }), BAD_REQUEST, /who is asking/);
  await fails(ask(matter, one, { born_on: "2999-01-01" }), BAD_REQUEST, /birth/);
  await fails(ask(matter, one, { care_from: "2026-06-01", care_to: "2026-05-01" }), BAD_REQUEST, /dates of care/i);
  await fails(ask(matter, [{ provider: "Harbor", lines: ["bill|made up|2026-01-01"] }]), BAD_REQUEST, /refresh/);
  await fails(ask(matter, [...one, { provider: "Summit", lines: [pain, knee] }]), BAD_REQUEST, /two letters/);
  assert.deepEqual(await requests(matter), [], "nothing was saved along the way");
  await ask(matter, one);
  await fails(ask(matter, one), BAD_REQUEST, /already/);
  await ask(matter, [{ provider: "Summit", lines: [knee] }]);
  assert.equal((await requests(matter)).length, 2);
});

test("a draft can be changed, worded by hand and deleted, and a sent letter is kept as it was", opts, async () => {
  const { matter, pain } = await threeGaps("Drafts");
  const [id] = await ask(matter, [{ provider: "Harbor Pain Center", lines: [pain] }]);
  const letter = async () => (await about(matter, /Harbor/)).letter;
  assert.equal(await letter(), null, "a draft follows its details until someone rewords it");
  await change(id, { action: "letter", text: "Please send the records.\n" });
  assert.equal(await letter(), "Please send the records.");
  await change(id, { action: "edit", ...DETAILS, provider: "Harbor Pain Center", address: "5 Harbor Way", signer: "Lee" });
  assert.equal(await letter(), null, "new details write the letter again");
  await fails(change(id, { action: "letter", text: "x", revision: 0 }), CONFLICT);
  await fails(change(id, { action: "dance" }), BAD_REQUEST);

  await change(id, { action: "sent", on: "2026-06-20", due: "" });
  const kept = await about(matter, /Harbor/);
  assert.deepEqual([kept.status, kept.sent_on, kept.due_on], ["sent", "2026-06-20", "2026-07-20"], "30 days unless the firm picks a date");
  assert.match(kept.letter ?? "", /Records of care on May 5, 2026, including visit notes/);
  await fails(change(id, { action: "letter", text: "x" }), BAD_REQUEST, /sent/);
  await fails(change(id, { action: "edit", ...DETAILS, provider: "x" }), BAD_REQUEST, /sent/);
  await fails(inA((db) => lib.requests.deleteRequest(db, orgA, sam, id)), BAD_REQUEST, /sent/);
  await change(id, { action: "due", due: "2026-08-01" });
  assert.equal((await about(matter, /Harbor/)).due_on, "2026-08-01");
  await fails(change(id, { action: "due", due: "2026-06-01" }), BAD_REQUEST);

  await change(id, { action: "draft" });
  const back = await about(matter, /Harbor/);
  assert.deepEqual([back.status, back.sent_on, back.due_on, back.letter], ["draft", null, null, null]);
  await inA((db) => lib.requests.deleteRequest(db, orgA, sam, id));
  assert.deepEqual(await requests(matter), []);
});

test("a person can say what arrived, that it was refused, or take that back", opts, async () => {
  const { matter, vault, orthoId } = await sent("By hand");
  await change(orthoId, { action: "arrived", items: [0] });
  assert.equal((await about(matter, /Summit/)).status, "part");
  await addText(vault, "other.txt", "Facility: County EMS\n03/14/2026 Transported one patient.");
  await read(vault);
  assert.equal((await about(matter, /Summit/)).status, "part", "a person's word stands when other files are read");
  await change(orthoId, { action: "arrived", items: [0, 1] });
  assert.equal((await about(matter, /Summit/)).status, "received");
  await change(orthoId, { action: "arrived", items: [] });
  assert.equal((await about(matter, /Summit/)).status, "sent");
  await fails(change(orthoId, { action: "arrived", items: [7] }), BAD_REQUEST);

  await fails(change(orthoId, { action: "refused", note: "" }), BAD_REQUEST);
  await change(orthoId, { action: "refused", note: "They want their own form" });
  const no = await about(matter, /Summit/);
  assert.deepEqual([no.status, no.note], ["refused", "They want their own form"]);
  await change(orthoId, { action: "waiting" });
  assert.deepEqual([(await about(matter, /Summit/)).status, (await about(matter, /Summit/)).note], ["sent", ""]);
});

test("settling a line changes its request, and undoing it changes it back", opts, async () => {
  const { matter, vault, pain, painId } = await sent("Settled");
  const reply = await addText(vault, "reply.txt", "Nothing readable here.");
  await inA((db) => lib.answers.answerMissing(db, orgA, sam, matter, { keys: [pain], status: "covered", document_id: reply }));
  assert.equal((await about(matter, /Harbor/)).status, "received");
  await inA((db) => lib.answers.undoAnswer(db, orgA, sam, matter, { keys: [pain] }));
  assert.equal((await about(matter, /Harbor/)).status, "sent");
  await inA((db) => lib.answers.answerMissing(db, orgA, sam, matter, { keys: [pain], status: "not_needed", reason: "Not claiming it" }));
  const r = await about(matter, /Harbor/);
  assert.deepEqual([r.id, r.status, r.items[0].state], [painId, "sent", "dropped"]);
});

/** A case whose letters are the only ones out, so reminders for other tests' cases don't count. */
async function onlySent(name: string) {
  await inA((db) => db.query("UPDATE record_requests SET status = 'refused' WHERE status IN ('sent', 'part')"));
  return sent(name, "2026-06-20", "2026-07-20");
}
const bells = (matter: string, who = sam) =>
  inA(async (db) => (await db.query<{ title: string; body: string }>("SELECT title, body FROM notifications WHERE user_id = $1 AND kind = 'request_due' AND starts_with(link, $2) ORDER BY created_at", [who, `/matters/${matter}`])).rows);

test("a reminder goes out a week before the due date and once when it's late", opts, async () => {
  const { matter, painId, orthoId } = await onlySent("Reminders");
  await change(orthoId, { action: "due", due: "2027-07-20" });
  const send = (today: string) => lib.alerts.sendRequestAlerts(orgA, "", today);
  assert.equal(await send("2026-07-01"), 0);
  assert.equal(await send("2026-07-13"), 1);
  assert.equal(await send("2026-07-20"), 0, "due today is not late");
  assert.equal(await send("2026-07-21"), 1);
  assert.equal(await send("2026-07-25"), 0);
  const [soon, late] = await bells(matter);
  assert.equal(soon.title, "Records due in 7 days: Reminders");
  assert.equal(late.title, "Records request is late: Reminders");
  assert.doesNotMatch(soon.title + soon.body + late.title + late.body, /Harbor|Dana/, "emails carry no provider and no patient");
  assert.equal((await bells(matter, walled)).length, 0);
  await change(painId, { action: "due", due: "2026-08-20" });
  assert.equal(await send("2026-08-14"), 1, "a new due date reminds again");
});

test("no reminder once it's in, refused, not needed, settled or closed", opts, async () => {
  const { matter, vault, painId, orthoId, knee, bill } = await onlySent("Quiet");
  const send = () => lib.alerts.sendRequestAlerts(orgA, "", "2026-07-21");
  await addText(vault, "harbor-reply.txt", PAIN_NOTE);
  await inA((db) => lib.answers.answerMissing(db, orgA, sam, matter, { keys: [knee], status: "not_needed", reason: "x" }));
  const line = (await records(matter)).missing.find((m) => m.keys.includes(bill));
  await inA((db) => lib.answers.answerMissing(db, orgA, sam, matter, { keys: line?.keys, status: "not_needed", reason: "x" }));
  await change(painId, { action: "refused", note: "Lost in a fire" });
  assert.equal(await send(), 0);
  await change(painId, { action: "waiting" });
  await inA((db) => db.query("UPDATE matters SET status = 'closed' WHERE id = $1", [matter]));
  assert.equal(await send(), 0);
  await inA((db) => db.query("UPDATE matters SET status = 'open' WHERE id = $1", [matter]));
  await inA((db) => db.query("UPDATE injury_cases SET stage = 'settled' WHERE matter_id = $1", [matter]));
  assert.equal(await send(), 0);
  await inA((db) => db.query("UPDATE injury_cases SET stage = 'records' WHERE matter_id = $1", [matter]));
  assert.equal(await send(), 1);
  assert.equal((await about(matter, /Summit/)).id, orthoId);
});

test("a late request gets a second letter with its own due date", opts, async () => {
  const { matter, orthoId } = await sent("Second letter");
  await change(orthoId, { action: "arrived", items: [0] });
  await change(orthoId, { action: "letter", second: true, text: "Please hurry." });
  assert.equal((await about(matter, /Summit/)).second, "Please hurry.");
  await change(orthoId, { action: "letter", second: true, text: "" });
  assert.equal((await about(matter, /Summit/)).second, null);
  await change(orthoId, { action: "second_sent", on: "2026-07-25", due: "" });
  const r = await about(matter, /Summit/);
  assert.deepEqual([r.status, r.second_sent_on, r.due_on], ["part", "2026-07-25", "2026-08-08"]);
  assert.match(r.second ?? "", /On June 20, 2026, we wrote/);
  await fails(change(orthoId, { action: "second_sent", on: "2026-07-26", due: "" }), BAD_REQUEST, /already/);
  await fails(change(orthoId, { action: "draft" }), BAD_REQUEST);
});

test("a blank left in a sent letter can be filled in, and what was sent stays the same", opts, async () => {
  const { matter, orthoId } = await sent("Late address");
  await fails(change(orthoId, { action: "fill" }), BAD_REQUEST, /Add at least one/);
  await change(orthoId, { action: "fill", address: "9 Summit Road", reply_to: "Another firm" });
  const r = await about(matter, /Summit/);
  assert.deepEqual([r.address, r.reply_to, r.status], ["9 Summit Road", DETAILS.reply_to, "sent"]);
  await fails(change(orthoId, { action: "fill", address: "Somewhere else" }), BAD_REQUEST, /Add at least one/);
});

test("late requests come first in the list", opts, async () => {
  const { matter, painId } = await sent("Late first", "2026-06-20", "2099-01-01");
  assert.equal((await requests(matter)).some((r) => (r.days_left ?? 0) < 0), false);
  await change(painId, { action: "due", due: "2026-07-20" });
  const { missing } = await records(matter);
  assert.ok(missing.length);
  await change((await about(matter, /Summit/)).id, { action: "draft" });
  assert.deepEqual((await requests(matter)).map((r) => [r.id === painId, r.status]), [[true, "sent"], [false, "draft"]]);
});

test("Key dates and the calendar link show when a reply is due, without naming the provider", opts, async () => {
  const { matter } = await sent("Dated", "2026-06-20", "2027-01-05");
  const mine = await inA((db) => lib.alerts.requestDeadlines(db, sam, 3650));
  assert.deepEqual(mine.filter((d) => d.matter_id === matter).map((d) => [d.matter, d.due_on, d.requests]), [["Dated", "2027-01-05", 2]]);
  for (const who of [viewer, walled]) assert.deepEqual((await inA((db) => lib.alerts.requestDeadlines(db, who, 3650))).filter((d) => d.matter_id === matter), []);
  const ics = async (who: string) => (await lib.dates.calendarFor(await lib.dates.newCalendarLink(orgA, who), "https://app.example.com")) ?? "";
  const cal = await ics(sam);
  assert.match(cal, /SUMMARY:Records due: Dated/);
  assert.match(cal, /DTSTART;VALUE=DATE:20270105/);
  assert.doesNotMatch(cal, /Harbor|Summit|Dana/);
  assert.doesNotMatch(await ics(walled), /Records due/);
});

test("other firms, walled people, people off the team and closed matters are kept out", opts, async () => {
  const { matter, pain } = await threeGaps("Kept out");
  const letters = [{ provider: "Harbor Pain Center", lines: [pain] }];
  const [id] = await ask(matter, letters);
  await fails(lib.db.withOrg(orgB, (db) => lib.requests.createRequests(db, orgB, outsider, matter, { ...DETAILS, letters })), NOT_FOUND);
  await fails(lib.db.withOrg(orgB, (db) => lib.requests.changeRequest(db, orgB, outsider, id, { action: "due", due: "2027-01-01", revision: 0 })), NOT_FOUND);
  await fails(lib.db.withOrg(orgB, (db) => lib.requests.deleteRequest(db, orgB, outsider, id)), NOT_FOUND);
  await fails(lib.db.withOrg(orgB, (db) => lib.docx.exportRequest(db, orgB, outsider, id, false)), NOT_FOUND);
  assert.deepEqual((await lib.db.withOrg(orgB, (db) => db.query("SELECT 1 FROM record_requests"))).rows, []);
  for (const who of [walled, viewer]) {
    await fails(ask(matter, letters, {}, who), NOT_FOUND);
    await fails(change(id, { action: "sent", on: "2026-06-20" }, who), NOT_FOUND);
    await fails(inA((db) => lib.requests.deleteRequest(db, orgA, who, id)), NOT_FOUND);
    await fails(inA((db) => lib.docx.exportRequest(db, orgA, who, id, false)), NOT_FOUND);
  }
  await fails(inA((db) => lib.docx.exportRequest(db, orgA, sam, randomUUID(), false)), NOT_FOUND);
  await inA((db) => db.query("UPDATE matters SET status = 'closed' WHERE id = $1", [matter]));
  await assert.rejects(change(id, { action: "sent", on: "2026-06-20" }));
  assert.ok((await inA((db) => lib.docx.exportRequest(db, orgA, sam, id, false))).file.length > 0, "a closed matter's letters can still be read");
});

test("the Word letter holds the whole letter, and the second one asks for what's left", opts, async () => {
  const { matter, orthoId, painId } = await sent("Word");
  const text = async (id: string, second: boolean) => {
    const { file, filename } = await inA((db) => lib.docx.exportRequest(db, orgA, sam, id, second));
    const JSZip = (await import("jszip")).default;
    const xml = (await (await JSZip.loadAsync(file)).file("word/document.xml")?.async("string")) ?? "";
    // Tags out, words in. Matches "<w:t>"; https://regex101.com/?regex=%3C%5B%5E%3E%5D%2B%3E&flags=g&testString=%3Cw%3At%3EHi
    return { filename, words: xml.replace(/<[^>]+>/g, " ").replaceAll("&apos;", "'").replaceAll("&amp;", "&") };
  };
  const first = await text(painId, false);
  assert.equal(first.filename, "Records request - Harbor Pain Center - Word.docx");
  for (const re of [/Reyes Law Group/, /June 20, 2026/, /5 Harbor Way/, /May 4, 1988/, /Records of care on May 5, 2026/, /Sam Lee/]) assert.match(first.words, re);
  await change(orthoId, { action: "arrived", items: [0] });
  const second = await text(orthoId, true);
  assert.match(second.filename, /^Second records request/);
  assert.match(second.words, /Second request for medical records/);
  const { items } = await about(matter, /Summit/);
  assert.ok(second.words.includes(items[1].ask) && !second.words.includes(items[0].ask));
  const other = await threeGaps("Not sent");
  const [draft] = await ask(other.matter, [{ provider: "Harbor Pain Center", lines: [other.pain] }]);
  await fails(inA((db) => lib.docx.exportRequest(db, orgA, sam, draft, true)), BAD_REQUEST, /first letter/);
});

test("the wizard starts with what the case and earlier letters already say", opts, async () => {
  const start = (matter: string, who = sam) => inA(async (db) => (await lib.injury.injuryView(db, who, matter)).view?.requestStart);
  await inA((db) => db.query("DELETE FROM record_requests"));
  const first = await threeGaps("Start");
  assert.deepEqual(await start(first.matter), {
    patient: "Dana Reyes",
    born_on: "",
    care_from: "2026-03-14",
    from: { firm: { reply_to: "", signer: "Sam" }, patient: { reply_to: "", signer: "" } },
    addresses: [],
  });
  await ask(first.matter, [{ provider: "Harbor Pain Center", address: "5 Harbor Way", lines: [first.pain] }]);
  const again = await start(first.matter);
  assert.deepEqual([again?.born_on, again?.from.firm, again?.addresses], ["1988-05-04", { reply_to: DETAILS.reply_to, signer: "Sam Lee" }, [{ provider: "Harbor Pain Center", address: "5 Harbor Way" }]]);

  const { matter: next } = await newCase("Start again");
  const mine = await start(next);
  assert.deepEqual([mine?.born_on, mine?.from.firm.reply_to, mine?.addresses.length], ["", DETAILS.reply_to, 1], "your own address carries over, the other client's details don't");
  assert.deepEqual((await start(next, lee))?.addresses, [], "other people's letters on other matters don't");
  await inA((db) => db.query("INSERT INTO walls (org_id, matter_id, user_id, added_by) VALUES ($1, $2, $3, $4)", [orgA, first.matter, sam, lee]));
  assert.deepEqual((await start(next))?.addresses, [], "nor does anything from a matter you're walled off from");
});

test("a file taken out again opens the request, and a new gap at the same provider doesn't", opts, async () => {
  const { matter, vault } = await sent("Taken out");
  const reply = await addText(vault, "harbor-reply.txt", PAIN_NOTE);
  await read(vault);
  assert.equal((await about(matter, /Harbor/)).status, "received");
  await addText(vault, "harbor-later.txt", "Statement of charges\nProvider: Harbor Pain Center\n05/06/2026 99213 Office visit $150.00");
  await read(vault);
  assert.equal((await about(matter, /Harbor/)).status, "received", "another day's visit was never part of it");
  await inA((db) => db.query("DELETE FROM documents WHERE id = $1", [reply]));
  assert.equal((await about(matter, /Harbor/)).status, "sent");
});

test("holds, export and retention cover requests, and every step is in the log", opts, async () => {
  const { matter, painId, vault } = await sent("Exported");
  await addText(vault, "harbor-reply.txt", PAIN_NOTE);
  await read(vault);
  const log = await inA(async (db) => (await db.query<{ action: string }>("SELECT action FROM audit_events WHERE detail->>'matterId' = $1 AND action LIKE 'request.%' ORDER BY created_at, action", [matter])).rows.map((r) => r.action));
  assert.deepEqual(log, ["request.drafted", "request.drafted", "request.sent", "request.sent", "request.received"]);

  const JSZip = (await import("jszip")).default;
  const id = await lib.data.requestExport(orgA, lee, matter);
  await lib.data.buildExport(orgA, id);
  const zip = await JSZip.loadAsync((await lib.data.exportFile(orgA, id, matter, lee)).data);
  const csv = (await zip.file("records requests.csv")?.async("string")) ?? "";
  assert.match(csv, /Exported.*Harbor Pain Center.*Received.*2026-06-20.*2026-07-20/);
  const letters = Object.keys(zip.files).filter((f) => /^request letters\/./.test(f));
  assert.equal(letters.length, 2);
  assert.match((await zip.file(letters.find((f) => /Harbor/.test(f)) ?? "")?.async("string")) ?? "", /Records of care on May 5, 2026/);
  assert.match((await zip.file("README.txt")?.async("string")) ?? "", /records requests\.csv/);

  await inA((db) => db.query("UPDATE matters SET hold = true WHERE id = $1", [matter]));
  await assert.rejects(inA((db) => db.query("DELETE FROM record_requests WHERE id = $1", [painId])), /legal hold/);
  await inA((db) => db.query("UPDATE matters SET hold = false WHERE id = $1", [matter]));
  await inA((db) => db.query("DELETE FROM injury_cases WHERE matter_id = $1", [matter]));
  assert.equal((await inA((db) => db.query("SELECT 1 FROM record_requests WHERE matter_id = $1", [matter]))).rows.length, 0);
});
