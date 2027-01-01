import pg from "pg";

// One shared pool per server process. In dev, Next.js reloads modules, so keep
// the pool on globalThis to avoid opening a new pool on every reload.
const globalForDb = globalThis as unknown as { __whitlockPool?: pg.Pool };

/** How long to wait for a free connection. Past this the request fails, so a busy pool can't hold every request forever. */
const CONNECT_WAIT_MS = 30_000;

export function getPool(): pg.Pool {
  if (!globalForDb.__whitlockPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local and fill it in.");
    }
    globalForDb.__whitlockPool = new pg.Pool({
      connectionString,
      max: Number(process.env.DATABASE_POOL_SIZE ?? 10),
      connectionTimeoutMillis: CONNECT_WAIT_MS,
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

/** Slow work (like sending email) to do once an open transaction has saved and given its connection back. */
const afterwards = new WeakMap<Db, (() => Promise<unknown>)[]>();

/** Run `fn` after this transaction commits, with no connection held. It doesn't run when the transaction fails. */
export function afterCommit(db: Db, fn: () => Promise<unknown>): void {
  const list = afterwards.get(db);
  if (!list) throw new Error("afterCommit: no open transaction");
  list.push(fn);
}

/** Run fn in a transaction on its own connection, then what it left for after the commit. */
async function transaction<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  const later: (() => Promise<unknown>)[] = [];
  afterwards.set(client, later);
  let result: T;
  try {
    await client.query("BEGIN");
    result = await fn(client);
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    afterwards.delete(client);
    client.release();
  }
  const done = await Promise.allSettled(later.map((run) => run()));
  done.forEach((d) => d.status === "rejected" && console.error("after commit", d.reason));
  return result;
}

/**
 * Run work for ONE firm inside a transaction.
 * Sets `app.org_id` for this transaction only, so Postgres Row-Level Security
 * limits every tenant-table read and write to that firm. Don't call the AI or another
 * outside service in here: each one would hold a connection for as long as it takes.
 */
export async function withOrg<T>(orgId: string, fn: (db: Db) => Promise<T>): Promise<T> {
  if (!isUuid(orgId)) throw new Error("withOrg: invalid org id");
  return transaction(async (db) => {
    await db.query("SELECT set_config('app.org_id', $1, true)", [orgId]);
    return fn(db);
  });
}

/** Run work on global tables inside one transaction (no firm set). */
export async function withTx<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  return transaction(fn);
}

/** Set the firm for the rest of an open transaction (used right after creating a firm). */
export async function setOrg(db: Db, orgId: string): Promise<void> {
  if (!isUuid(orgId)) throw new Error("setOrg: invalid org id");
  await db.query("SELECT set_config('app.org_id', $1, true)", [orgId]);
}
