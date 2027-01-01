// Contract tracking: dates read from signed contracts, fixed values kept, alerts sent once, the calendar feed and regulation watch.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
delete process.env.ANTHROPIC_API_KEY;

const orgA = randomUUID();
const orgB = randomUUID();
const lawyer = randomUUID();
const outsider = randomUUID();
const ids = { matter: "", vault: "", doc: "", vaultB: "" };
const TODAY = "2026-01-02";
const NOTICE_DUE = "2026-12-02";
const END = "2027-01-01";
const SIXTY_DAYS_OUT = 60;
const TWENTY_DAYS_OUT = 20;
const SNOOZE_ENDS_OUT = 15;
const THREE_DAYS_OUT = 3;
const TOO_FAR_OUT = 200;
const DAY_MS = 86_400_000;
const ISO_DAY = "YYYY-MM-DD".length;
const MIN_TERMS = 5;
const ICS_LINE_MAX = 75;
const TEN_YEARS = 3650;
const MONTH_LEAD = 30;
const TWO = 2;

/** The call fails with a message that holds this text. */
async function rejectsWith(p: Promise<unknown>, text: string): Promise<void> {
  await assert.rejects(p, (err: Error) => err.message.toLowerCase().includes(text.toLowerCase()));
}

const CONTRACT = [
  'SUPPLY AGREEMENT between Acme Corp ("Acme") and Brightline LLC ("Brightline").',
  "This agreement is effective as of January 1, 2025.",
  "This agreement lasts for two (2) years from the effective date.",
  "It renews for one (1) year unless either party gives notice of non-renewal thirty (30) days before the end date.",
  "Brightline shall pay each invoice within forty-five (45) days.",
  "Acme shall keep the goods insured.",
  "Either party may terminate this agreement on ninety (90) days written notice.",
  "Data privacy: Brightline shall process personal data only on Acme's written instructions.",
].join("\n");

type Lib = {
  db: typeof import("../lib/db");
  terms: typeof import("../lib/contract-terms");
  alerts: typeof import("../lib/date-alerts");
  watch: typeof import("../lib/reg-watch");
};
let lib: Lib;

before(async () => {
  if (!url) return;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  lib = {
    db: await import("../lib/db"),
    terms: await import("../lib/contract-terms"),
    alerts: await import("../lib/date-alerts"),
    watch: await import("../lib/reg-watch"),
  };
  await lib.db.query("INSERT INTO organizations (id, name) VALUES ($1, 'Tracking firm A'), ($2, 'Tracking firm B')", [orgA, orgB]);
  await lib.db.query("INSERT INTO users (id, email, name, password_hash) VALUES ($1::uuid, $1::text || '@example.com', 'Lee', 'x'), ($2::uuid, $2::text || '@example.com', 'Out', 'x')", [lawyer, outsider]);
  await lib.db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'owner'), ($3, $4, 'owner')", [orgA, lawyer, orgB, outsider]);
  await lib.db.withOrg(orgA, async (db) => {
    ids.matter = (await db.query<{ id: string }>("INSERT INTO matters (org_id, name, created_by) VALUES ($1, 'Acme supply', $2) RETURNING id", [orgA, lawyer])).rows[0].id;
    await db.query("INSERT INTO matter_members (org_id, matter_id, user_id, role) VALUES ($1, $2, $3, 'lead')", [orgA, ids.matter, lawyer]);
    ids.vault = (await db.query<{ id: string }>("INSERT INTO vaults (org_id, name, created_by, visibility, matter_id) VALUES ($1, 'Signed', $2, 'firm', $3) RETURNING id", [orgA, lawyer, ids.matter])).rows[0].id;
    ids.doc = (
      await db.query<{ id: string }>(
        "INSERT INTO documents (org_id, vault_id, filename, mime_type, size_bytes, storage_key, status) VALUES ($1, $2, 'supply.txt', 'text/plain', 5, 'x', 'ready') RETURNING id",
        [orgA, ids.vault],
      )
    ).rows[0].id;
    await db.query("INSERT INTO document_pages (org_id, document_id, page_no, text) VALUES ($1, $2, 1, $3)", [orgA, ids.doc, CONTRACT]);
    await db.query("INSERT INTO chunks (org_id, vault_id, document_id, page_no, seq, text) VALUES ($1, $2, $3, 1, 0, $4)", [orgA, ids.vault, ids.doc, CONTRACT]);
  });
  await lib.db.withOrg(orgB, async (db) => {
    ids.vaultB = (await db.query<{ id: string }>("INSERT INTO vaults (org_id, name, created_by, visibility) VALUES ($1, 'Other firm', $2, 'firm') RETURNING id", [orgB, outsider])).rows[0].id;
  });
});

after(async () => {
  if (!url) return;
  await lib.db.withTx(async (db) => {
    await db.query("SELECT set_config('app.purge', 'on', true)");
    await db.query("DELETE FROM organizations WHERE id = ANY($1::uuid[])", [[orgA, orgB]]);
  });
  await lib.db.query("DELETE FROM jobs WHERE org_id = ANY($1::uuid[])", [[orgA, orgB]]);
  await lib.db.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [[lawyer, outsider]]);
  await lib.db.getPool().end();
});

test("the demo reader finds the start, end, notice deadline, payment and obligations, each with its quote", opts, () => {
  const found = lib.terms.demoTerms(CONTRACT, ["Acme", "Brightline"]);
  const byLabel = (l: string) => found.find((t) => t.label === l);
  assert.equal(byLabel("Start date")?.date, "2025-01-01");
  assert.equal(byLabel("End date")?.date, END);
  assert.equal(byLabel("Notice to stop auto-renewal")?.date, NOTICE_DUE, "end date minus the 30-day notice period");
  assert.equal(byLabel("Notice to terminate")?.value, "ninety (90) days");
  assert.equal(byLabel("Payment terms")?.party, "Brightline");
  assert.ok(found.some((t) => t.kind === "obligation" && t.party === "Acme" && t.quote.includes("insured")));
  assert.ok(found.every((t) => CONTRACT.includes(t.quote)), "every quote is in the contract");
});

test("tracking a Vault queues every file, and a value a person fixed stays fixed when read again", opts, async () => {
  const queued = await lib.db.withOrg(orgA, (db) => lib.terms.trackVault(db, orgA, ids.vault, true));
  assert.equal(queued, 1);
  const jobs = await lib.db.query<{ n: number }>("SELECT count(*)::int AS n FROM jobs WHERE kind = 'contract-terms' AND org_id = $1", [orgA]);
  assert.equal(jobs[0].n, 1);
  const added = await lib.terms.readContract(orgA, ids.doc);
  assert.ok(added >= MIN_TERMS, `found ${added}`);
  const terms = await lib.db.withOrg(orgA, (db) => lib.terms.vaultTerms(db, ids.vault));
  const end = terms.find((t) => t.label === "End date");
  assert.ok(end);
  await lib.db.withOrg(orgA, (db) => lib.terms.fixTerm(db, lawyer, end.id, { value: "Ends at the close of 2026", due_on: "2026-12-31" }));
  await rejectsWith(lib.db.withOrg(orgA, (db) => lib.terms.fixTerm(db, lawyer, end.id, { due_on: "31/12/2026" })), "YYYY-MM-DD");
  await lib.terms.readContract(orgA, ids.doc);
  const again = await lib.db.withOrg(orgA, (db) => lib.terms.vaultTerms(db, ids.vault));
  const ends = again.filter((t) => t.label === "End date");
  assert.equal(ends.length, 1, "the fixed value is not added a second time");
  assert.equal(ends[0].due_on, "2026-12-31");
  assert.equal(ends[0].value, "Ends at the close of 2026");
  assert.equal(again.length, terms.length, "the other values were read again, not doubled");
});

test("an alert goes out once per lead time, a snooze sends it again when it ends, and done stops it", opts, async () => {
  assert.equal(lib.alerts.leadFor(SIXTY_DAYS_OUT), lib.alerts.LEAD_DAYS[0]);
  assert.equal(lib.alerts.leadFor(TWENTY_DAYS_OUT), lib.alerts.LEAD_DAYS[1]);
  assert.equal(lib.alerts.leadFor(THREE_DAYS_OUT), lib.alerts.LEAD_DAYS[2]);
  assert.equal(lib.alerts.leadFor(TOO_FAR_OUT), null);
  const notice = (await lib.db.withOrg(orgA, (db) => lib.terms.vaultTerms(db, ids.vault))).find((t) => t.label === "Notice to stop auto-renewal");
  assert.ok(notice?.due_on);
  const day = (offset: number) => new Date(Date.parse(notice.due_on ?? "") - offset * DAY_MS).toISOString().slice(0, ISO_DAY);
  const notes = async () => (await lib.db.withOrg(orgA, (db) => db.query<{ n: number }>("SELECT count(*)::int AS n FROM notifications WHERE kind = 'date_alert' AND user_id = $1", [lawyer]))).rows[0].n;
  const first = await lib.alerts.sendDateAlerts(orgA, "", day(SIXTY_DAYS_OUT));
  assert.ok(first >= 1);
  const before = await notes();
  assert.equal(await lib.alerts.sendDateAlerts(orgA, "", day(SIXTY_DAYS_OUT - 1)), 0, "the 90-day alert is not sent twice");
  assert.equal(await notes(), before);
  await lib.alerts.sendDateAlerts(orgA, "", day(TWENTY_DAYS_OUT));
  assert.equal(await notes(), before + 1, "the 30-day alert goes out");
  await lib.db.withOrg(orgA, (db) => db.query("UPDATE date_alerts SET snoozed_until = $2::date WHERE term_id = $1 AND days_before = $3", [notice.id, day(SNOOZE_ENDS_OUT), MONTH_LEAD]));
  await lib.alerts.sendDateAlerts(orgA, "", day(SNOOZE_ENDS_OUT));
  assert.equal(await notes(), before + TWO, "the alert is sent again when the snooze ends");
  await lib.db.withOrg(orgA, (db) => lib.alerts.setAlert(db, lawyer, notice.id, { done: true }));
  await lib.alerts.sendDateAlerts(orgA, "", day(THREE_DAYS_OUT));
  assert.equal(await notes(), before + TWO, "no 7-day alert once the date is done");
});

test("a date marked done stays done, and its alert is not sent again, when the contract is read again", opts, async () => {
  const find = async () => (await lib.db.withOrg(orgA, (db) => lib.terms.vaultTerms(db, ids.vault))).find((t) => t.label === "Notice to stop auto-renewal");
  const was = await find();
  const alerts = () => lib.db.withOrg(orgA, (db) => db.query<{ term_id: string; done: boolean; days_before: number }>("SELECT term_id, done_at IS NOT NULL AS done, days_before FROM date_alerts WHERE due_on = $1::date ORDER BY days_before", [NOTICE_DUE]));
  const before = (await alerts()).rows;
  await lib.terms.readContract(orgA, ids.doc);
  const now = await find();
  assert.notEqual(now?.id, was?.id, "the contract was read again");
  const after = (await alerts()).rows;
  assert.ok(after.some((a) => a.done));
  assert.deepEqual(after, before.map((a) => ({ ...a, term_id: now?.id })));
  const sent = () => lib.db.withOrg(orgA, (db) => db.query<{ n: number }>("SELECT count(*)::int AS n FROM notifications WHERE kind = 'date_alert' AND title LIKE 'Notice to stop%'"));
  const notes = (await sent()).rows[0].n;
  await lib.alerts.sendDateAlerts(orgA, "", NOTICE_DUE);
  assert.equal((await sent()).rows[0].n, notes, "nothing goes out for a date that is done");
});

test("alerts go only to current members who can open the Vault, and to admins when nobody else is left", opts, async () => {
  const people = { left: randomUUID(), team: randomUUID(), walled: randomUUID() };
  const all = Object.values(people);
  await lib.db.query("INSERT INTO users (id, email, name, password_hash) SELECT x, x::text || '@example.com', 'P', 'x' FROM unnest($1::uuid[]) x", [all]);
  await lib.db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'member'), ($1, $3, 'member')", [orgA, people.team, people.walled]);
  const due = "2030-05-01";
  /** A tracked Vault with one date in it, and who was told about that date. */
  const told = async (visibility: string, creator: string, matterId: string | null) => {
    const vault = await lib.db.withOrg(orgA, async (db) => {
      const v = (await db.query<{ id: string }>("INSERT INTO vaults (org_id, name, created_by, visibility, matter_id, tracks_contracts) VALUES ($1, 'V', $2, $3, $4, true) RETURNING id", [orgA, creator, visibility, matterId])).rows[0].id;
      const d = (await db.query<{ id: string }>("INSERT INTO documents (org_id, vault_id, filename, mime_type, size_bytes, storage_key, status) VALUES ($1, $2, 'lease.txt', 'text/plain', 5, 'x', 'ready') RETURNING id", [orgA, v])).rows[0].id;
      await db.query("INSERT INTO contract_terms (org_id, document_id, kind, label, value, due_on) VALUES ($1, $2, 'end', 'End date', '', $3::date)", [orgA, d, due]);
      return v;
    });
    await lib.alerts.sendDateAlerts(orgA, "", "2030-04-25");
    const r = await lib.db.withOrg(orgA, (db) => db.query<{ user_id: string }>("SELECT user_id FROM notifications WHERE kind = 'date_alert' AND link LIKE '/vault/' || $1 || '/%'", [vault]));
    return r.rows.map((x) => x.user_id).sort();
  };
  const matter = await lib.db.withOrg(orgA, async (db) => {
    const m = (await db.query<{ id: string }>("INSERT INTO matters (org_id, name, created_by) VALUES ($1, 'Lease', $2) RETURNING id", [orgA, lawyer])).rows[0].id;
    await db.query("INSERT INTO matter_members (org_id, matter_id, user_id, role) SELECT $1, $2, x, 'member' FROM unnest($3::uuid[]) x", [orgA, m, all]);
    await db.query("INSERT INTO walls (org_id, matter_id, user_id, added_by) VALUES ($1, $2, $3, $4)", [orgA, m, people.walled, lawyer]);
    return m;
  });
  assert.deepEqual(await told("matter", lawyer, matter), [people.team], "no one who left or is walled off");
  assert.deepEqual(await told("private", lawyer, matter), [lawyer], "the team can't open this Vault, so its maker is told");
  assert.deepEqual(await told("private", people.left, null), [lawyer], "the maker left, so an admin is told");
  await lib.db.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [all]);
});

test("a day that doesn't exist is left blank", opts, async () => {
  assert.equal(lib.terms.dayOf("2026-02-30"), "");
  assert.equal(lib.terms.dayOf("2026-1-5xxx"), "");
  assert.equal(lib.terms.dayOf("2026-02-28"), "2026-02-28");
  assert.equal(lib.terms.dayOf("March 1, 2026"), "2026-03-01");
  assert.equal(lib.terms.dayOf("2026-02-28 or 2026-03-01"), "");
});

test("the calendar link serves an iCal file, the old link stops after a new one, and only the owner's firm is in it", opts, async () => {
  const notice = (await lib.db.withOrg(orgA, (db) => lib.terms.vaultTerms(db, ids.vault))).find((t) => t.label === "Notice to stop auto-renewal");
  assert.ok(notice);
  const soon = new Date(Date.now() + MONTH_LEAD * DAY_MS).toISOString().slice(0, ISO_DAY);
  await lib.db.withOrg(orgA, (db) => lib.terms.fixTerm(db, lawyer, notice.id, { due_on: soon }));
  const token = await lib.alerts.newCalendarLink(orgA, lawyer);
  const ics = await lib.alerts.calendarFor(token, "https://app.example.com");
  assert.ok(ics);
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n"));
  assert.ok(ics.includes("BEGIN:VEVENT"));
  assert.ok(ics.includes("SUMMARY:Notice to stop auto-renewal: supply.txt"));
  assert.ok(ics.split("\r\n").every((l) => l.length <= ICS_LINE_MAX), "long lines are folded");
  const event = lib.alerts.toIcs([{ id: "x", document_id: "d", filename: "a,b;c.txt", vault_id: "v", kind: "end", label: "End date", value: "line1\nline2", due_on: TODAY, party: "", quote: "", edited_by: null, vault: "V", matter_id: null, matter: null, alert_id: null, done: false, snoozed_until: null }], "");
  assert.ok(event.includes("SUMMARY:End date: a\\,b\\;c.txt"));
  assert.ok(event.includes("DESCRIPTION:line1\\nline2"));
  assert.ok(event.includes("DTSTART;VALUE=DATE:20260102") && event.includes("DTEND;VALUE=DATE:20260103"));
  assert.ok(ics?.includes("Notice to stop auto-renewal"));
  await lib.db.withOrg(orgA, (db) => lib.alerts.setAlert(db, lawyer, notice.id, { done: true }));
  assert.ok(!(await lib.alerts.calendarFor(token, ""))?.includes("Notice to stop auto-renewal"), "a date that is done leaves the calendar");
  const fresh = await lib.alerts.newCalendarLink(orgA, lawyer);
  assert.equal(await lib.alerts.calendarFor(token, ""), null, "the old link stops working");
  assert.ok(await lib.alerts.calendarFor(fresh, ""));
  assert.equal(await lib.alerts.calendarFor("not-a-token", ""), null);
  const other = await lib.alerts.newCalendarLink(orgB, outsider);
  const theirs = await lib.alerts.calendarFor(other, "");
  assert.ok(theirs && !theirs.includes("supply.txt"), "another firm's calendar has none of this firm's dates");
});

test("regulation watch saves each new rule once, lists affected contracts, and tells the person who set it", opts, async () => {
  const realFetch = globalThis.fetch;
  let asked = "";
  globalThis.fetch = (async (input: string | URL | Request) => {
    asked = String(input);
    return new Response(
      JSON.stringify({ results: [{ document_number: "2026-00123", title: "Privacy Rule for Data Brokers", html_url: "https://www.federalregister.gov/d/2026-00123", publication_date: "2026-03-01" }] }),
      { headers: { "Content-Type": "application/json" } },
    );
  }) as typeof fetch;
  try {
    const watchId = await lib.db.withOrg(orgA, (db) => lib.watch.addWatch(db, orgA, lawyer, lib.watch.watchInput({ source: "federal_register", topic: "data privacy" })));
    assert.throws(() => lib.watch.watchInput({ source: "other", topic: "x" }), (err: Error) => err.message.includes("Federal Register"));
    assert.equal(await lib.watch.checkWatches(orgA, ""), 1);
    assert.ok(asked.includes("conditions%5Bterm%5D=data+privacy"), asked);
    assert.equal(await lib.watch.checkWatches(orgA, ""), 0, "the same rule is not saved twice");
    const [w] = await lib.db.withOrg(orgA, (db) => lib.watch.listWatches(db, lawyer));
    assert.equal(w.id, watchId);
    assert.equal(w.hits.length, 1);
    assert.equal(w.hits[0].affected[0]?.filename, "supply.txt");
    assert.ok(w.hits[0].affected[0].reason.toLowerCase().includes("personal data") || w.hits[0].affected[0].reason.toLowerCase().includes("privacy"));
    const told = await lib.db.withOrg(orgA, (db) => db.query("SELECT 1 FROM notifications WHERE kind = 'reg_watch' AND user_id = $1", [lawyer]));
    assert.equal(told.rows.length, 1);
  } finally {
    globalThis.fetch = realFetch;
  }
});

/** Run with the web faked: `answer` gets each address and returns the JSON body, or a status to fail with. */
async function withWeb(answer: (u: URL) => unknown, run: () => Promise<void>): Promise<void> {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request) => {
    const body = answer(new URL(String(input)));
    return typeof body === "number" ? new Response("down", { status: body }) : new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  try {
    await run();
  } finally {
    globalThis.fetch = realFetch;
  }
}

const fedDoc = (n: number) => ({ document_number: `2026-${n}`, title: `Privacy rule ${n}`, html_url: `https://www.federalregister.gov/d/2026-${n}`, publication_date: "2026-04-01" });
const SERVER_DOWN = 503;

test("each reader of a watch sees only the contracts they can open, and is told the same number", opts, async () => {
  const wanda = randomUUID();
  await lib.db.query("INSERT INTO users (id, email, name, password_hash) VALUES ($1::uuid, $1::text || '@example.com', 'Wanda', 'x')", [wanda]);
  try {
    await lib.db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'member')", [orgA, wanda]);
    await lib.db.withOrg(orgA, (db) => db.query("INSERT INTO walls (org_id, matter_id, user_id, added_by) VALUES ($1, $2, $3, $4)", [orgA, ids.matter, wanda, lawyer]));
    const mine = await lib.db.withOrg(orgA, (db) => lib.watch.listWatches(db, lawyer));
    assert.equal(mine[0].hits[0].affected_total, 1);
    const theirs = await lib.db.withOrg(orgA, (db) => lib.watch.listWatches(db, wanda));
    assert.equal(theirs[0].hits.length, 1, "the rule itself is for the whole firm");
    assert.deepEqual([theirs[0].hits[0].affected, theirs[0].hits[0].affected_total], [[], 0]);

    await lib.db.withOrg(orgA, (db) => lib.watch.addWatch(db, orgA, wanda, { source: "federal_register", topic: "personal data" }));
    await withWeb(() => ({ results: [fedDoc(1)] }), async () => void (await lib.watch.checkWatches(orgA, "")));
    const told = await lib.db.withOrg(orgA, (db) => db.query<{ body: string }>("SELECT body FROM notifications WHERE kind = 'reg_watch' AND user_id = $1", [wanda]));
    assert.deepEqual(told.rows.map((r) => r.body), ["1 new document."]);

    await lib.db.withOrg(orgA, (db) => db.query("UPDATE documents SET status = 'failed' WHERE id = $1", [ids.doc]));
    const later = await lib.db.withOrg(orgA, (db) => lib.watch.listWatches(db, lawyer));
    assert.deepEqual(later[0].hits[0].affected, [], "a contract that is gone leaves the list");
  } finally {
    await lib.db.withOrg(orgA, async (db) => {
      await db.query("UPDATE documents SET status = 'ready' WHERE id = $1", [ids.doc]);
      await db.query("DELETE FROM reg_watches WHERE created_by = $1", [wanda]);
    });
    await lib.db.query("DELETE FROM users WHERE id = $1", [wanda]);
  }
});

test("a regulation check says when a source is down, and clears that once it answers", opts, async () => {
  await withWeb(() => SERVER_DOWN, async () => {
    assert.equal(await lib.watch.checkWatches(orgA, ""), 0);
    const problems = await lib.db.withOrg(orgA, lib.watch.watchProblems);
    assert.ok(problems[0].includes("couldn't reach the Federal Register"), problems[0]);
  });
  await withWeb(() => ({ results: [] }), async () => void (await lib.watch.checkWatches(orgA, "")));
  assert.deepEqual(await lib.db.withOrg(orgA, lib.watch.watchProblems), []);
});

test("every page of Federal Register results is read", opts, async () => {
  await withWeb(
    (u) => ({ total_pages: 2, results: [fedDoc(Number(u.searchParams.get("page")))] }),
    async () => assert.deepEqual((await lib.watch.searchFederalRegister("privacy", "2026-01-01")).map((h) => h.ref), ["2026-1", "2026-2"]),
  );
});

test("a law that EUR-Lex lists weeks after its own date is still found", opts, async () => {
  let asked = "";
  const binding = (celex: string, date: string) => ({ celex: { value: celex }, title: { value: "Data act" }, date: { value: date } });
  await withWeb(
    (u) => {
      asked = u.searchParams.get("query") ?? "";
      return { results: { bindings: [binding("32026R0001", "2026-02-20"), binding("32020R0001", "2020-02-20")] } };
    },
    async () => assert.deepEqual((await lib.watch.searchEurLex("data act", "2026-03-15")).map((h) => h.ref), ["32026R0001"]),
  );
  assert.ok(asked.includes('STR(?date) >= "2026-01-14"'), asked);
});

test("another firm sees none of the terms, alerts or watches", opts, async () => {
  await lib.db.withOrg(orgB, async (db) => {
    const counts = await db.query<{ t: number; a: number; w: number; h: number }>(
      "SELECT (SELECT count(*) FROM contract_terms)::int AS t, (SELECT count(*) FROM date_alerts)::int AS a, (SELECT count(*) FROM reg_watches)::int AS w, (SELECT count(*) FROM reg_hits)::int AS h",
    );
    assert.deepEqual(counts.rows[0], { t: 0, a: 0, w: 0, h: 0 });
    assert.equal((await lib.terms.upcomingDates(db, outsider, { days: TEN_YEARS, from: "2025-01-01" })).length, 0);
    await rejectsWith(lib.terms.fixTerm(db, outsider, randomUUID(), { value: "x" }), "not found");
  });
});
