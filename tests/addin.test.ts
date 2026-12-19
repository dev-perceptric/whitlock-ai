// Word add-in: bearer tokens, who can use them, and the ask, edit and draft calls (demo AI).
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };
const UNAUTHORIZED = 401;
const NOT_FOUND = 404;
const BAD_REQUEST = 400;
const VAULT_SOURCE = 2;

delete process.env.ANTHROPIC_API_KEY;

const org = randomUUID();
const lawyer = randomUUID();
const walled = randomUUID();
const ids = { vault: "", matter: "", token: "", walledToken: "" };

type Lib = { db: typeof import("../lib/db"); addin: typeof import("../lib/addin") };
let lib: Lib;

const bearer = (token: string) => new Request("http://x/api/word/me", { headers: { Authorization: `Bearer ${token}` } });
const statusOf = (status: number) => (e: { status?: number }) => e.status === status;

before(async () => {
  if (!url) return;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  lib = { db: await import("../lib/db"), addin: await import("../lib/addin") };
  const { query, withOrg } = lib.db;
  await query("INSERT INTO organizations (id, name) VALUES ($1, 'Word firm')", [org]);
  await Promise.all([lawyer, walled].map((id) => query("INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, 'Wendy', 'x')", [id, `${id}@example.com`])));
  await Promise.all([lawyer, walled].map((id) => query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'member')", [org, id])));
  await withOrg(org, async (db) => {
    ids.matter = (await db.query<{ id: string }>("INSERT INTO matters (org_id, name, created_by) VALUES ($1, 'Acme lease', $2) RETURNING id", [org, lawyer])).rows[0].id;
    ids.vault = (
      await db.query<{ id: string }>("INSERT INTO vaults (org_id, name, created_by, visibility, matter_id) VALUES ($1, 'Acme files', $2, 'firm', $3) RETURNING id", [org, lawyer, ids.matter])
    ).rows[0].id;
    const doc = (
      await db.query<{ id: string }>(
        "INSERT INTO documents (org_id, vault_id, filename, mime_type, size_bytes, storage_key, status) VALUES ($1, $2, 'precedent.txt', 'text/plain', 5, 'x', 'ready') RETURNING id",
        [org, ids.vault],
      )
    ).rows[0].id;
    await db.query("INSERT INTO chunks (org_id, vault_id, document_id, page_no, seq, text) VALUES ($1, $2, $3, 1, 0, 'Our precedent caps liability at fees paid.')", [org, ids.vault, doc]);
    await db.query("INSERT INTO walls (org_id, matter_id, user_id, added_by) VALUES ($1, $2, $3, $4)", [org, ids.matter, walled, lawyer]);
  });
  ids.token = (await lib.addin.issueToken(lawyer, org)).token;
  ids.walledToken = (await lib.addin.issueToken(walled, org)).token;
});

after(async () => {
  if (!url) return;
  const { query, getPool } = lib.db;
  await query("DELETE FROM organizations WHERE id = $1", [org]);
  await query("DELETE FROM users WHERE id = ANY($1)", [[lawyer, walled]]);
  await getPool().end();
});

test("a token signs the add-in in, and only its hash is stored", opts, async () => {
  const ctx = await lib.addin.addinContext(bearer(ids.token));
  assert.equal(ctx.user.id, lawyer);
  assert.equal(ctx.org.name, "Word firm");
  const stored = await lib.db.query<{ token_hash: string }>("SELECT token_hash FROM addin_tokens WHERE user_id = $1", [lawyer]);
  assert.ok(stored.every((r) => r.token_hash !== ids.token));
});

test("missing, wrong and expired tokens are refused", opts, async () => {
  await assert.rejects(lib.addin.addinContext(new Request("http://x")), statusOf(UNAUTHORIZED));
  await assert.rejects(lib.addin.addinContext(bearer("nope")), statusOf(UNAUTHORIZED));
  const { token } = await lib.addin.issueToken(lawyer, org);
  const ctx = await lib.addin.addinContext(bearer(token));
  await lib.db.query("UPDATE addin_tokens SET expires_at = now() - interval '1 minute' WHERE token_hash = $1", [ctx.tokenHash]);
  await assert.rejects(lib.addin.addinContext(bearer(token)), statusOf(UNAUTHORIZED));
});

test("signing out ends the token", opts, async () => {
  const { token } = await lib.addin.issueToken(lawyer, org);
  const ctx = await lib.addin.addinContext(bearer(token));
  await lib.addin.revokeToken(ctx.tokenHash);
  await assert.rejects(lib.addin.addinContext(bearer(token)), statusOf(UNAUTHORIZED));
});

test("the walled lawyer does not see the walled Vault in Word", opts, async () => {
  const mine = await lib.addin.addinHome(await lib.addin.addinContext(bearer(ids.token)));
  const theirs = await lib.addin.addinHome(await lib.addin.addinContext(bearer(ids.walledToken)));
  assert.ok(mine.vaults.some((v) => v.id === ids.vault));
  assert.ok(!theirs.vaults.some((v) => v.id === ids.vault));
  assert.ok(mine.prompts.length > 0, "Library prompts are offered");
  const ctx = await lib.addin.addinContext(bearer(ids.walledToken));
  await assert.rejects(lib.addin.askInWord(ctx, { question: "Cap?", text: "Some clause.", vaultId: ids.vault }), statusOf(NOT_FOUND));
});

test("ask reads the selection and the Vault, numbered as sources", opts, async () => {
  const ctx = await lib.addin.addinContext(bearer(ids.token));
  const r = await lib.addin.askInWord(ctx, { question: "What caps liability?", text: "Liability is unlimited.", scope: "selection", vaultId: ids.vault });
  assert.ok(r.answer.length > 0);
  assert.deepEqual(
    r.sources.map((s) => [s.n, s.filename]),
    [
      [1, "Selected text"],
      [VAULT_SOURCE, "precedent.txt"],
    ],
  );
  await assert.rejects(lib.addin.askInWord(ctx, { question: "Anything?", text: "" }), statusOf(BAD_REQUEST));
});

test("edit plans tracked changes from the paragraphs", opts, async () => {
  const ctx = await lib.addin.addinContext(bearer(ids.token));
  const edits = await lib.addin.redlineInWord(ctx, { instructions: "Plain English", paragraphs: ["1. Term.", "The Tenant shall pay rent monthly."] });
  assert.equal(edits.length, 1);
  assert.equal(edits[0].found, true);
  assert.ok(edits[0].replace.includes("will"));
});

test("draft returns text and is audited", opts, async () => {
  const ctx = await lib.addin.addinContext(bearer(ids.token));
  const draft = await lib.addin.draftInWord(ctx, { request: "A confidentiality clause" });
  assert.ok(draft.length > 0);
  const actions = await lib.db.withOrg(org, async (db) => (await db.query<{ action: string }>("SELECT action FROM audit_events WHERE action LIKE 'word.%'")).rows.map((r) => r.action));
  assert.ok(["word.asked", "word.redlined", "word.drafted"].every((a) => actions.includes(a)));
});

test("removing someone from the firm ends their Word sign-in", opts, async () => {
  await lib.db.query("DELETE FROM memberships WHERE org_id = $1 AND user_id = $2", [org, walled]);
  await assert.rejects(lib.addin.addinContext(bearer(ids.walledToken)), statusOf(UNAUTHORIZED));
});
