// Spaces: guests sign in with one-time invite links, see only what was shared,
// and lose access at once when revoked. Guest questions read shared files only.
// Run: TEST_DATABASE_URL=... DATABASE_URL=<same> npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const url = process.env.TEST_DATABASE_URL;
const NOT_FOUND = 404;
const BAD_REQUEST = 400;
const opts = { skip: !url && "TEST_DATABASE_URL is not set" };

const org = randomUUID();
const otherOrg = randomUUID();
const lead = randomUUID();
const walled = randomUUID();
const ids = { matter: "", otherMatter: "", vault: "", otherVault: "", shared: "", secret: "", otherDoc: "", space: "", otherSpace: "", chat: "", draft: "", guest: "" };

type Lib = {
  db: typeof import("../lib/db");
  spaces: typeof import("../lib/spaces");
};
let lib: Lib;

before(async () => {
  if (!url) return;
  const { migrate } = await import("../scripts/migrate");
  await migrate(url);
  lib = { db: await import("../lib/db"), spaces: await import("../lib/spaces") };
  const { query, withOrg } = lib.db;
  await query("INSERT INTO organizations (id, name) VALUES ($1, 'Space firm'), ($2, 'Other firm')", [org, otherOrg]);
  await Promise.all([lead, walled].map((id) => query("INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, 'T', 'x')", [id, `${id}@example.com`])));
  await Promise.all([lead, walled].map((id) => query("INSERT INTO memberships (org_id, user_id, role) VALUES ($1, $2, 'member')", [org, id])));
  await withOrg(org, async (db) => {
    const one = async (sql: string, args: unknown[]) => (await db.query<{ id: string }>(sql, args)).rows[0].id;
    const doc = async (vault: string, name: string, text: string) => {
      const id = await one(
        "INSERT INTO documents (org_id, vault_id, filename, mime_type, size_bytes, storage_key, status) VALUES ($1, $2, $3, 'text/plain', 5, 'x', 'ready') RETURNING id",
        [org, vault, name],
      );
      await db.query("INSERT INTO chunks (org_id, vault_id, document_id, page_no, seq, text) VALUES ($1, $2, $3, 1, 0, $4)", [org, vault, id, text]);
      return id;
    };
    ids.matter = await one("INSERT INTO matters (org_id, name) VALUES ($1, 'Harbor lease') RETURNING id", [org]);
    ids.otherMatter = await one("INSERT INTO matters (org_id, name) VALUES ($1, 'Other matter') RETURNING id", [org]);
    ids.vault = await one("INSERT INTO vaults (org_id, name, created_by, visibility, matter_id) VALUES ($1, 'Harbor', $2, 'firm', $3) RETURNING id", [org, lead, ids.matter]);
    ids.otherVault = await one("INSERT INTO vaults (org_id, name, created_by, visibility, matter_id) VALUES ($1, 'Other', $2, 'firm', $3) RETURNING id", [org, lead, ids.otherMatter]);
    ids.shared = await doc(ids.vault, "lease.txt", "The lease ends on 31 March 2030. Rent is 4,200 a month.");
    ids.secret = await doc(ids.vault, "strategy.txt", "Internal strategy: the lease rent could go to 3,900 if pressed.");
    ids.otherDoc = await doc(ids.otherVault, "other.txt", "Other matter lease rent notes.");
    ids.chat = await one("INSERT INTO chats (org_id, user_id, vault_id, matter_id, title) VALUES ($1, $2, $3, $4, 'Lease end') RETURNING id", [org, lead, ids.vault, ids.matter]);
    ids.draft = await one("INSERT INTO messages (org_id, chat_id, role, content, mode) VALUES ($1, $2, 'assistant', '# Notice', 'draft') RETURNING id", [org, ids.chat]);
    ids.space = await one("INSERT INTO spaces (org_id, matter_id, name) VALUES ($1, $2, 'Client room') RETURNING id", [org, ids.matter]);
    ids.otherSpace = await one("INSERT INTO spaces (org_id, matter_id, name) VALUES ($1, $2, 'Other room') RETURNING id", [org, ids.otherMatter]);
    ids.guest = await one("INSERT INTO space_guests (org_id, space_id, email) VALUES ($1, $2, 'ana@client.com') RETURNING id", [org, ids.space]);
    await db.query("INSERT INTO walls (org_id, matter_id, user_id) VALUES ($1, $2, $3)", [org, ids.matter, walled]);
  });
});

after(async () => {
  if (!url) return;
  const { query, getPool } = lib.db;
  await query("DELETE FROM organizations WHERE id = ANY($1)", [[org, otherOrg]]);
  await query("DELETE FROM users WHERE id = ANY($1)", [[lead, walled]]);
  await getPool().end();
});

const space = () => lib.db.withOrg(org, (db) => lib.spaces.requireSpace(db, lead, ids.space));

test("an invite link works once", opts, async () => {
  const token = await lib.spaces.createInvite(org, ids.space, ids.guest);
  const peek = await lib.spaces.peekInvite(token);
  assert.equal(peek?.spaceName, "Client room");
  assert.ok(await lib.spaces.peekInvite(token), "looking at the link does not use it up");
  const first = await lib.spaces.redeemInvite(token);
  assert.equal(first?.spaceId, ids.space);
  assert.equal(await lib.spaces.redeemInvite(token), null, "second use fails");
  assert.equal(await lib.spaces.peekInvite(token), null);
  const guest = await lib.spaces.guestFromToken(first!.sessionToken);
  assert.equal(guest?.spaceId, ids.space);
  assert.equal(guest?.email, "ana@client.com");
});

test("an old invite link fails, and a new link replaces the old one", opts, async () => {
  const old = await lib.spaces.createInvite(org, ids.space, ids.guest);
  const fresh = await lib.spaces.createInvite(org, ids.space, ids.guest);
  assert.equal(await lib.spaces.redeemInvite(old), null, "the older link stopped working");
  await lib.db.query("UPDATE guest_invites SET expires_at = now() - interval '1 minute' WHERE guest_id = $1", [ids.guest]);
  assert.equal(await lib.spaces.redeemInvite(fresh), null, "an expired link fails");
  assert.equal(await lib.spaces.redeemInvite(""), null);
  assert.equal(await lib.spaces.redeemInvite("not-a-token"), null);
});

test("only shared files reach the guest, and removing one takes effect at once", opts, async () => {
  const s = await space();
  const itemId = await lib.db.withOrg(org, (db) => lib.spaces.addItem(db, org, lead, s, "document", ids.shared));
  await lib.db.withOrg(org, async (db) => {
    assert.ok(await lib.spaces.guestDocument(db, ids.space, ids.shared));
    assert.equal(await lib.spaces.guestDocument(db, ids.space, ids.secret), null, "unshared file in the same Vault");
    assert.equal(await lib.spaces.guestDocument(db, ids.otherSpace, ids.shared), null, "another Space");
    const items = await lib.spaces.spaceItems(db, ids.space);
    assert.deepEqual(items.documents.map((d) => d.filename), ["lease.txt"]);
    await lib.spaces.removeItem(db, org, lead, ids.space, itemId);
    assert.equal(await lib.spaces.guestDocument(db, ids.space, ids.shared), null, "removed file is gone");
  });
});

test("guest questions read shared files only", opts, async () => {
  const s = await space();
  await lib.db.withOrg(org, (db) => lib.spaces.addItem(db, org, lead, s, "document", ids.shared));
  const sources = await lib.db.withOrg(org, (db) => lib.spaces.guestSources(db, ids.space, "What is the lease rent?"));
  assert.ok(sources.length > 0);
  assert.ok(sources.every((x) => x.documentId === ids.shared), "no source outside the Space");
  assert.ok(!sources.some((x) => x.text.includes("strategy")));
});

test("only work filed under the Space's matter can be shared", opts, async () => {
  const s = await space();
  await lib.db.withOrg(org, async (db) => {
    await assert.rejects(lib.spaces.addItem(db, org, lead, s, "document", ids.otherDoc), (e: { status: number }) => e.status === BAD_REQUEST);
    assert.ok(await lib.spaces.addItem(db, org, lead, s, "chat", ids.chat));
    assert.ok(await lib.spaces.addItem(db, org, lead, s, "draft", ids.draft));
    const items = await lib.spaces.spaceItems(db, ids.space);
    assert.equal(items.chats.length, 1);
    assert.equal(items.drafts[0].content, "# Notice");
    assert.ok(await lib.spaces.guestDraft(db, ids.space, ids.draft));
    assert.equal(await lib.spaces.guestDraft(db, ids.otherSpace, ids.draft), null);
  });
});

test("walled people cannot open the Space", opts, async () => {
  await lib.db.withOrg(org, async (db) => {
    await assert.rejects(lib.spaces.requireSpace(db, walled, ids.space), (e: { status: number }) => e.status === NOT_FOUND);
    assert.ok(await lib.spaces.requireSpace(db, walled, ids.otherSpace));
  });
});

test("a revoked guest loses access at once and cannot use a new link", opts, async () => {
  const token = await lib.spaces.createInvite(org, ids.space, ids.guest);
  const session = await lib.spaces.redeemInvite(token);
  assert.ok(await lib.spaces.guestFromToken(session!.sessionToken));
  const pending = await lib.spaces.createInvite(org, ids.space, ids.guest);
  await lib.db.withOrg(org, (db) => lib.spaces.revokeGuest(db, org, ids.space, ids.guest, lead));
  assert.equal(await lib.spaces.guestFromToken(session!.sessionToken), null);
  assert.equal(await lib.spaces.redeemInvite(pending), null);
  const activity = await lib.db.withOrg(org, (db) => db.query("SELECT action FROM space_activity WHERE space_id = $1", [ids.space]));
  const actions = activity.rows.map((r) => r.action);
  assert.ok(actions.includes("guest.joined") && actions.includes("guest.revoked") && actions.includes("document.shared"));
});

test("guest tables keep firms apart", opts, async () => {
  const seen = await lib.db.withOrg(otherOrg, (db) => db.query("SELECT 1 FROM spaces UNION ALL SELECT 1 FROM space_guests UNION ALL SELECT 1 FROM space_items"));
  assert.equal(seen.rows.length, 0);
});
