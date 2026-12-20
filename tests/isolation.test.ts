// Checks that Postgres Row-Level Security keeps firms apart.
// Run: TEST_DATABASE_URL=postgres://user:pass@localhost:5432/whitlock_test npm test
// Use a throwaway database and a normal (non-superuser) role.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { migrate } from "../scripts/migrate";

const url = process.env.TEST_DATABASE_URL;
const pool = url ? new pg.Pool({ connectionString: url, max: 4 }) : null;

const orgA = randomUUID();
const orgB = randomUUID();
let vaultA = "";

async function asOrg<T>(orgId: string | null, fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await pool!.connect();
  try {
    await c.query("BEGIN");
    if (orgId) await c.query("SELECT set_config('app.org_id', $1, true)", [orgId]);
    const out = await fn(c);
    await c.query("COMMIT");
    return out;
  } catch (err) {
    await c.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    c.release();
  }
}

before(async () => {
  if (!pool) return;
  await migrate(url!);
  const role = await pool.query("SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user");
  assert.equal(role.rows[0].rolsuper, false, "test role must not be a superuser");
  assert.equal(role.rows[0].rolbypassrls, false, "test role must not have BYPASSRLS");
  await pool.query("INSERT INTO organizations (id, name) VALUES ($1, 'Firm A'), ($2, 'Firm B')", [orgA, orgB]);
  vaultA = await asOrg(orgA, async (c) => {
    const r = await c.query("INSERT INTO vaults (org_id, name) VALUES ($1, 'A secret vault') RETURNING id", [orgA]);
    return r.rows[0].id as string;
  });
});

after(async () => {
  if (!pool) return;
  await asOrg(orgA, (c) => c.query("DELETE FROM vaults WHERE id = $1", [vaultA]));
  await pool.query("DELETE FROM organizations WHERE id = ANY($1)", [[orgA, orgB]]);
  await pool.end();
});

const opts = { skip: !url && "TEST_DATABASE_URL is not set" };

test("a firm sees its own rows", opts, async () => {
  const rows = await asOrg(orgA, (c) => c.query("SELECT id FROM vaults WHERE id = $1", [vaultA]));
  assert.equal(rows.rowCount, 1);
});

test("another firm cannot see the rows", opts, async () => {
  const rows = await asOrg(orgB, (c) => c.query("SELECT id FROM vaults WHERE id = $1", [vaultA]));
  assert.equal(rows.rowCount, 0);
});

test("no firm set means no rows", opts, async () => {
  const rows = await asOrg(null, (c) => c.query("SELECT id FROM vaults"));
  assert.equal(rows.rowCount, 0);
});

test("another firm cannot update or delete the rows", opts, async () => {
  const upd = await asOrg(orgB, (c) => c.query("UPDATE vaults SET name = 'hacked' WHERE id = $1", [vaultA]));
  assert.equal(upd.rowCount, 0);
  const del = await asOrg(orgB, (c) => c.query("DELETE FROM vaults WHERE id = $1", [vaultA]));
  assert.equal(del.rowCount, 0);
});

test("a firm cannot write rows for another firm", opts, async () => {
  await assert.rejects(
    asOrg(orgB, (c) => c.query("INSERT INTO vaults (org_id, name) VALUES ($1, 'x')", [orgA])),
    /row-level security/,
  );
});

test("a firm cannot link to another firm's vault", opts, async () => {
  await assert.rejects(
    asOrg(orgB, (c) =>
      c.query(
        "INSERT INTO documents (org_id, vault_id, filename, mime_type, size_bytes, storage_key, status) VALUES ($1, $2, 'a.txt', 'text/plain', 1, 'k', 'processing')",
        [orgB, vaultA],
      ),
    ),
    /foreign key/,
  );
});

test("every tenant table has forced RLS", opts, async () => {
  const r = await pool!.query(
    `SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relkind = 'r'
       AND EXISTS (SELECT 1 FROM information_schema.columns k WHERE k.table_name = c.relname AND k.column_name = 'org_id')
       AND c.relname NOT IN ('memberships', 'sessions')
       AND NOT (c.relrowsecurity AND c.relforcerowsecurity)`,
  );
  assert.deepEqual(r.rows, []);
});

test("matters stay inside their firm", opts, async () => {
  const matterA = await asOrg(orgA, async (c) => {
    const r = await c.query(
      "INSERT INTO matters (org_id, vault_id, title, client_name) VALUES ($1, $2, 'Reyes v. Pacific', 'Jordan Reyes') RETURNING id",
      [orgA, vaultA],
    );
    return r.rows[0].id as string;
  });
  try {
    const seen = await asOrg(orgB, (c) => c.query("SELECT id FROM matters WHERE id = $1", [matterA]));
    assert.equal(seen.rowCount, 0);
    // Firm B cannot attach a demand to firm A's matter, even with its own org_id.
    await assert.rejects(
      asOrg(orgB, (c) => c.query("INSERT INTO demands (org_id, matter_id) VALUES ($1, $2)", [orgB, matterA])),
      /foreign key/,
    );
    // Firm B cannot open a matter on firm A's vault.
    await assert.rejects(
      asOrg(orgB, (c) => c.query("INSERT INTO matters (org_id, vault_id, title, client_name) VALUES ($1, $2, 'x', 'x')", [orgB, vaultA])),
      /foreign key/,
    );
  } finally {
    await asOrg(orgA, (c) => c.query("DELETE FROM matters WHERE id = $1", [matterA]));
  }
});
