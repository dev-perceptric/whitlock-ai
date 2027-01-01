// The Outlook add-in and inbox triage: saving an email with its attachments as linked files,
// asking and replying with the email as a source, the one-hour issues list link, and the daily
// triage of Microsoft 365 email (faked with a stub fetch).
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
delete process.env.ANTHROPIC_API_KEY;
const KEY_BYTES = 32;
process.env.CONNECTOR_KEY = randomBytes(KEY_BYTES).toString("hex");
process.env.MS_GRAPH_URL = "http://graph.test/v1.0";

const orgA = randomUUID();
const orgB = randomUUID();
const lee = randomUUID();
const walled = randomUUID();
const outsider = randomUUID();
const ids: Record<string, string> = {};
const OK = 200;
const FORBIDDEN = 403;
const DOWN = 503;
const ATTACHMENTS = 3;
const HOUR_MS = 3_600_000;
const TWO_HOURS = 2;
/** Two people, two emails each that need action. */
const EACH = 2;
const PEOPLE = 2;
const YEAR_DAYS = 365;

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
const CONTRACT = "Supply Agreement\nThe Supplier shall deliver the goods.\nThis Agreement ends on December 31, 2027.";

const EMAIL = {
  subject: "Acme supply: signed agreement\r\nBcc: someone@evil.test",
  from: "Dana Client <dana@acme.test>",
  to: "lee@firm.test",
  cc: "",
  date: "Mon, 14 Dec 2026 10:00:00 GMT",
  body: "Hi Lee,\n\nAttached are the signed agreement, the schedule and the notes. Please confirm the delivery terms by January 15, 2027.\n\nDana",
  attachments: [
    { name: "supply.txt", content: b64(CONTRACT) },
    { name: "schedule.md", content: b64("# Schedule\nDelivery every Monday.") },
    { name: "notes.txt", content: b64("Price is fixed for two years.") },
  ],
};

type Lib = {
  db: typeof import("../lib/db");
  outlook: typeof import("../lib/outlook");
  triage: typeof import("../lib/inbox-triage");
  box: typeof import("../lib/secretbox");
};
let lib: Lib;
const realFetch = globalThis.fetch;
let graphStatus = OK;
let graphCalls: string[] = [];

const reply = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

/** A fake Microsoft Graph inbox. */
async function fakeGraph(input: string | URL | Request): Promise<Response> {
  const u = new URL(String(input));
  graphCalls.push(u.pathname + u.search);
  if (graphStatus !== OK) return reply(graphStatus, { error: { code: "ErrorAccessDenied" } });
  return reply(OK, {
    value: [
      {
        id: "m1",
        subject: "Acme supply - comments",
        from: { emailAddress: { name: "Dana Client", address: "dana@acme.test" } },
        receivedDateTime: new Date().toISOString(),
        bodyPreview: "Please send your comments on the schedule by March 2, 2027.",
        webLink: "https://outlook.office.com/m1",
      },
      {
        id: "m2",
        subject: "Weekly newsletter",
        from: { emailAddress: { address: "news@example.test" } },
        receivedDateTime: new Date().toISOString(),
        bodyPreview: "This week in legal technology.",
        webLink: "",
      },
      {
        id: "m3",
        subject: "Globex lease",
        from: { emailAddress: { address: "pat@globex.test" } },
        receivedDateTime: new Date().toISOString(),
        bodyPreview: "Can you review the lease?",
        webLink: "",
      },
    ],
  });
}

const ctxFor = (orgId: string, userId: string) => ({
  user: { id: userId, email: `${userId}@example.com`, name: "Lee" },
  org: { id: orgId, name: orgId === orgA ? "Mail firm A" : "Mail firm B" },
  role: "owner" as const,
  tokenHash: "x",
});

/** The call fails with a message that holds this text. */
async function rejectsWith(p: Promise<unknown>, text: string): Promise<void> {
  await assert.rejects(p, (err: Error) => err.message.toLowerCase().includes(text.toLowerCase()));
}

before(async () => {
  if (!url) return;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  lib = { db: await import("../lib/db"), outlook: await import("../lib/outlook"), triage: await import("../lib/inbox-triage"), box: await import("../lib/secretbox") };
  await lib.db.query("INSERT INTO organizations (id, name) VALUES ($1, 'Mail firm A'), ($2, 'Mail firm B')", [orgA, orgB]);
  await lib.db.query(
    "INSERT INTO users (id, email, name, password_hash) VALUES ($1::uuid, $1::text || '@example.com', 'Lee', 'x'), ($2::uuid, $2::text || '@example.com', 'Wall', 'x'), ($3::uuid, $3::text || '@example.com', 'Out', 'x')",
    [lee, walled, outsider],
  );
  await lib.db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'owner'), ($1, $3, 'member'), ($4, $5, 'owner')", [orgA, lee, walled, orgB, outsider]);
  await lib.db.withOrg(orgA, async (db) => {
    ids.matter = (await db.query<{ id: string }>("INSERT INTO matters (org_id, name, client, created_by) VALUES ($1, 'Acme supply', 'Acme', $2) RETURNING id", [orgA, lee])).rows[0].id;
    ids.vault = (await db.query<{ id: string }>("INSERT INTO vaults (org_id, name, created_by, visibility, matter_id) VALUES ($1, 'Acme', $2, 'firm', $3) RETURNING id", [orgA, lee, ids.matter])).rows[0].id;
    await db.query("INSERT INTO walls (org_id, matter_id, user_id, added_by) VALUES ($1, $2, $3, $4)", [orgA, ids.matter, walled, lee]);
  });
});

after(async () => {
  globalThis.fetch = realFetch;
  if (!url) return;
  await lib.db.withTx(async (db) => {
    await db.query("SELECT set_config('app.purge', 'on', true)");
    await db.query("DELETE FROM organizations WHERE id = ANY($1::uuid[])", [[orgA, orgB]]);
  });
  await lib.db.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [[lee, walled, outsider]]);
  await lib.db.getPool().end();
});

test("the email's headers stay on one line, and its file name is safe", opts, async () => {
  const e = lib.outlook.emailInput({ email: EMAIL });
  assert.equal(e.subject.includes("\n"), false);
  const eml = lib.outlook.toEml(e).toString("utf8");
  const headerLines = eml.split("\r\n\r\n")[0].split("\r\n");
  assert.equal(headerLines.some((l) => l.startsWith("Bcc:")), false);
  assert.equal(lib.outlook.emailFilename({ ...e, subject: 'Re: a/b "c"' }), "Re  a b  c.eml");
  assert.throws(() => lib.outlook.emailInput({ email: {} }), (err: Error) => err.message.includes("Open an email"));
  const long = { ...EMAIL, body: "a".repeat(200_001) };
  assert.throws(() => lib.outlook.emailInput({ email: long }), (err: Error) => err.message.includes("too long"));
});

test("saving an email with 3 attachments makes 4 linked files in the Vault", opts, async () => {
  const saved = await lib.outlook.saveEmail(ctxFor(orgA, lee), { vaultId: ids.vault, email: EMAIL });
  assert.ok(saved.documentId);
  assert.equal(saved.files.filter((f) => f.ok).length, ATTACHMENTS + 1);
  const rows = await lib.db.withOrg(orgA, (db) =>
    db.query<{ filename: string; parent_id: string | null; doc_type: string | null }>("SELECT filename, parent_id, doc_type FROM documents WHERE vault_id = $1 ORDER BY created_at", [ids.vault]),
  );
  const email = rows.rows.find((r) => r.filename.endsWith(".eml"));
  assert.equal(email?.doc_type, "Email");
  assert.equal(rows.rows.filter((r) => r.parent_id === saved.documentId).length, ATTACHMENTS);
  const audit = await lib.db.withOrg(orgA, (db) => db.query("SELECT 1 FROM audit_events WHERE action = 'outlook.saved'"));
  assert.equal(audit.rows.length, 1);
  await rejectsWith(lib.outlook.saveEmail(ctxFor(orgB, outsider), { vaultId: ids.vault, email: EMAIL }), "not found");
  await rejectsWith(lib.outlook.saveEmail(ctxFor(orgA, walled), { vaultId: ids.vault, email: EMAIL }), "not found");
});

test("asking and replying use the email and its attachments as sources", opts, async () => {
  const r = await lib.outlook.askEmail(ctxFor(orgA, lee), { question: "When does the agreement end?", email: EMAIL });
  assert.ok(r.sources.some((s) => s.filename === "This email"));
  assert.ok(r.sources.some((s) => s.filename === "supply.txt" && s.text.includes("December 31, 2027")));
  assert.ok(r.answer.length > 0);
  const withVault = await lib.outlook.askEmail(ctxFor(orgA, lee), { question: "delivery", email: EMAIL, vaultId: ids.vault });
  assert.ok(withVault.sources.some((s) => s.vaultId === ids.vault));
  const { draft, notice } = await lib.outlook.draftReply(ctxFor(orgA, lee), { email: EMAIL });
  assert.ok(draft.length > 0);
  assert.equal(notice, "", "every attachment was read");
  const locked = { ...EMAIL, attachments: [...EMAIL.attachments, { name: "lease.pdf", content: b64("%PDF-1.4 broken") }] };
  const partial = await lib.outlook.askEmail(ctxFor(orgA, lee), { question: "What does the lease say?", email: locked });
  assert.ok(partial.notice.includes("couldn't read lease.pdf"));
  assert.ok((await lib.outlook.draftReply(ctxFor(orgA, lee), { email: locked })).notice.includes("lease.pdf"));
  await rejectsWith(lib.outlook.askEmail(ctxFor(orgA, walled), { question: "x", email: EMAIL, vaultId: ids.vault }), "not found");
});

test("an attachment review gives an issues list link that works for an hour, only while its maker is in the firm", opts, async () => {
  const r = await lib.outlook.reviewAttachment(ctxFor(orgA, lee), { attachment: EMAIL.attachments[0] }, "https://app.test");
  assert.ok(r.reviewId);
  assert.ok(r.issuesUrl.startsWith("https://app.test/api/outlook/issues-list/"));
  const token = r.issuesUrl.split("/").pop() ?? "";
  const found = await lib.outlook.reviewForLink(token);
  assert.equal(found?.review.id, r.reviewId);
  assert.equal(found?.org.name, "Mail firm A");
  assert.equal(await lib.outlook.reviewForLink("not-a-token"), null);
  const stored = await lib.db.query<{ token_hash: string }>("SELECT token_hash FROM outlook_links WHERE review_id = $1", [r.reviewId]);
  assert.notEqual(stored[0].token_hash, token);
  await lib.db.query("UPDATE outlook_links SET expires_at = now() - interval '1 minute' WHERE review_id = $1", [r.reviewId]);
  assert.equal(await lib.outlook.reviewForLink(token), null);
  const again = await lib.outlook.newIssuesLink(orgA, walled, r.reviewId);
  await lib.db.query("DELETE FROM memberships WHERE org_id = $1 AND user_id = $2", [orgA, walled]);
  assert.equal(await lib.outlook.reviewForLink(again), null);
  await lib.db.query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'member')", [orgA, walled]);
  const long = [...Array.from({ length: 3_500 }, (_, i) => `Filler line ${i}.`), "The Supplier accepts unlimited liability."].join("\n");
  const review = await lib.outlook.reviewAttachment(ctxFor(orgA, lee), { attachment: { name: "long.txt", content: b64(long) } }, "");
  assert.ok(review.issues.some((i) => i.title === "Uncapped liability"), "the last lines are reviewed too");
  await rejectsWith(lib.outlook.reviewAttachment(ctxFor(orgA, lee), { attachment: { name: "photo.png", content: b64("x") } }, ""), "could not read");
});

test("the demo triage finds the ask, the deadline and the matter", opts, async () => {
  const today = new Date("2026-12-19T00:00:00Z");
  const matters = [{ id: "m-acme", number: "", name: "Acme supply", client: "Acme" }];
  const mail = [
    { id: "1", subject: "Acme supply", from: "Dana", received: "", preview: "Thanks. Please sign the schedule by January 8, 2027. Best.", webLink: "" },
    { id: "2", subject: "Newsletter", from: "News", received: "", preview: "This week in law.", webLink: "" },
  ];
  const [a, b] = lib.triage.demoTriage(mail, matters, today);
  assert.equal(a.needsAction, true);
  assert.equal(a.due, "2027-01-08");
  assert.equal(a.matterId, "m-acme");
  assert.ok(a.action.startsWith("Please sign"));
  assert.equal(b.needsAction, false);
  assert.equal(lib.triage.matchMatter("re: ac", matters), "");
});

test("daily triage lists email needing action by matter, adds deadlines, and hides walled matters", opts, async () => {
  globalThis.fetch = fakeGraph as typeof fetch;
  graphCalls = [];
  await lib.db.withOrg(orgA, async (db) => {
    const tokens = lib.box.seal({ access_token: "graph-token", refresh_token: "rt", expires_at: Date.now() + TWO_HOURS * HOUR_MS });
    await db.query("INSERT INTO connections (org_id, user_id, provider, account_email, account_name, tokens) VALUES ($1, $2, 'microsoft', 'lee@firm.test', 'Lee', $3), ($1, $4, 'microsoft', 'w@firm.test', 'Wall', $3)", [
      orgA,
      lee,
      tokens,
      walled,
    ]);
  });
  const added = await lib.triage.triageFirm(orgA, "https://app.test");
  assert.equal(added, EACH * PEOPLE);
  assert.ok(graphCalls[0].includes("/me/mailFolders/inbox/messages"));
  const mine = await lib.db.withOrg(orgA, (db) => lib.triage.listInbox(db, lee));
  assert.equal(mine.length, EACH);
  const acme = mine.find((i) => i.subject.startsWith("Acme"));
  assert.equal(acme?.matter_id, ids.matter);
  assert.equal(acme?.due_on, "2027-03-02");
  const theirs = await lib.db.withOrg(orgA, (db) => lib.triage.listInbox(db, walled));
  assert.equal(theirs.find((i) => i.subject.startsWith("Acme"))?.matter, null);
  const deadlines = await lib.db.withOrg(orgA, (db) => lib.triage.inboxDeadlines(db, lee, YEAR_DAYS));
  assert.deepEqual(deadlines.map((d) => d.due_on), ["2027-03-02"]);
  const note = await lib.db.withOrg(orgA, (db) => db.query("SELECT title FROM notifications WHERE user_id = $1 AND kind = 'inbox'", [lee]));
  assert.equal(note.rows.length, 1);

  // A second run reads only newer email and adds nothing twice.
  assert.equal(await lib.triage.triageFirm(orgA, "https://app.test", lee), 0);
  assert.ok(graphCalls[graphCalls.length - 1].includes("receivedDateTime"));

  // Done, and only the person's own.
  await lib.db.withOrg(orgA, (db) => lib.triage.setInboxDone(db, lee, acme?.id ?? "", true));
  await rejectsWith(lib.db.withOrg(orgA, (db) => lib.triage.setInboxDone(db, walled, acme?.id ?? "", true)), "not found");
  const other = await lib.db.withOrg(orgB, (db) => lib.triage.listInbox(db, lee));
  assert.equal(other.length, 0);

  // Without Mail.Read, the person is asked to connect again.
  graphStatus = FORBIDDEN;
  assert.equal(await lib.triage.triageFirm(orgA, "https://app.test", lee), 0);
  const conn = await lib.db.withOrg(orgA, (db) => db.query<{ last_error: string }>("SELECT last_error FROM connections WHERE user_id = $1", [lee]));
  assert.equal(conn.rows[0].last_error, lib.triage.MAIL_SCOPE_MESSAGE);
  graphStatus = OK;

  // A failed check is kept for the Inbox page, and cleared by the next good one.
  const problem = () => lib.db.withOrg(orgA, (db) => lib.triage.inboxProblem(db, lee));
  graphStatus = DOWN;
  assert.equal(await lib.triage.triageFirm(orgA, "https://app.test", lee), 0);
  assert.ok((await problem())?.includes("couldn't finish reading your inbox"));
  graphStatus = OK;
  await lib.triage.triageFirm(orgA, "https://app.test", lee);
  assert.equal(await problem(), null);
  await lib.db.withOrg(orgA, (db) => db.query("UPDATE connections SET status = 'error', last_error = 'Sign-in expired.' WHERE user_id = $1", [lee]));
  assert.equal(await problem(), "Sign-in expired.");
  await lib.db.withOrg(orgA, (db) => db.query("UPDATE connections SET status = 'active', last_error = NULL WHERE user_id = $1", [lee]));

  await lib.triage.forgetInbox(orgA, walled);
  assert.equal((await lib.db.withOrg(orgA, (db) => lib.triage.listInbox(db, walled))).length, 0);
});

test("every page of new email is read, and a run that stops part-way goes on from there", opts, async () => {
  const at = (n: number) => new Date(Date.UTC(2026, 0, n)).toISOString();
  const message = (n: number) => ({ id: `page-${n}`, subject: `Ask ${n}`, receivedDateTime: at(n), bodyPreview: "Please reply." });
  let secondPageUp = false;
  globalThis.fetch = (async (input: string | URL | Request) => {
    const u = new URL(String(input));
    if (!u.searchParams.get("$skip")) return reply(OK, { value: [message(1)], "@odata.nextLink": `${u.origin}${u.pathname}?$skip=1` });
    return secondPageUp ? reply(OK, { value: [message(2)] }) : reply(DOWN, {});
  }) as typeof fetch;
  const readAt = async () => (await lib.db.withOrg(orgA, (db) => db.query<{ mail_read_at: Date }>("SELECT mail_read_at FROM connections WHERE user_id = $1", [lee]))).rows[0].mail_read_at;
  assert.equal(await lib.triage.triageFirm(orgA, "https://app.test", lee), 1);
  assert.equal((await readAt()).toISOString(), at(1), "the email after this one is still to be read");
  secondPageUp = true;
  assert.equal(await lib.triage.triageFirm(orgA, "https://app.test", lee), 1);
  const subjects = (await lib.db.withOrg(orgA, (db) => lib.triage.listInbox(db, lee))).map((i) => i.subject);
  assert.ok(["Ask 1", "Ask 2"].every((s) => subjects.includes(s)));
  globalThis.fetch = realFetch;
});
