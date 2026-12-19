import pg from "pg";

// One shared pool per server process. In dev, Next.js reloads modules, so keep
// the pool on globalThis to avoid opening a new pool on every reload.
const globalForDb = globalThis as unknown as { __whitlockPool?: pg.Pool };

export function getPool(): pg.Pool {
  if (!globalForDb.__whitlockPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local and fill it in.");
    }
    globalForDb.__whitlockPool = new pg.Pool({
      connectionString,
      max: Number(process.env.DATABASE_POOL_SIZE ?? 10),
      ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined,
    });
  }
  return globalForDb.__whitlockPool;
}

export type Db = pg.PoolClient;

/**
 * Query a GLOBAL table (users, organizations, memberships, sessions).
 * Tenant tables return no rows here, because no firm is set.
 */
export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const res = await getPool().query<T>(text, params);
  return res.rows;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

/**
 * Run work for ONE firm inside a transaction.
 * Sets `app.org_id` for this transaction only, so Postgres Row-Level Security
 * limits every tenant-table read and write to that firm.
 */
export async function withOrg<T>(orgId: string, fn: (db: Db) => Promise<T>): Promise<T> {
  if (!isUuid(orgId)) throw new Error("withOrg: invalid org id");
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('app.org_id', $1, true)", [orgId]);
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Run work on global tables inside one transaction (no firm set). */
export async function withTx<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Set the firm for the rest of an open transaction (used right after creating a firm). */
export async function setOrg(db: Db, orgId: string): Promise<void> {
  if (!isUuid(orgId)) throw new Error("setOrg: invalid org id");
  await db.query("SELECT set_config('app.org_id', $1, true)", [orgId]);
}
