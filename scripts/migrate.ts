// Applies SQL files in db/migrations in order, once each.
// Usage: npm run db:migrate   (reads DATABASE_URL)
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

const DIR = path.resolve("db/migrations");
/** Lock id shared by every migrate run. Closing the connection releases it. */
const MIGRATE_LOCK = 734_105_211;

/** Runs one migration file and records it, all in one transaction. */
async function applyFile(client: pg.Client, file: string): Promise<void> {
  const sql = fs.readFileSync(path.join(DIR, file), "utf8");
  await client.query("BEGIN");
  try {
    await client.query(sql);
    await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [file]);
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw new Error(`Migration ${file} failed: ${(err as Error).message}`);
  }
}

/** Size of one embedding (voyage-law-2 and voyage-3.5 both use 1024). */
const EMBED_DIMS = 1024;

/**
 * Vector search needs the pgvector extension, which only a database superuser can
 * install (deploy.sh does). Once it is there, add the embedding column. Runs on every
 * migrate, so a server that gets pgvector later picks it up. Returns true if it added the column.
 */
async function addVectors(client: pg.Client): Promise<boolean> {
  const ext = await client.query("SELECT 1 FROM pg_extension WHERE extname = 'vector'");
  if (!ext.rows.length) return false;
  const col = await client.query("SELECT 1 FROM information_schema.columns WHERE table_name = 'chunks' AND column_name = 'embedding'");
  if (col.rows.length) return false;
  await client.query(`ALTER TABLE chunks ADD COLUMN embedding vector(${EMBED_DIMS})`);
  return true;
}

export async function migrate(connectionString: string): Promise<string[]> {
  const client = new pg.Client({
    connectionString,
    ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined,
  });
  await client.connect();
  const applied: string[] = [];
  try {
    const role = await client.query<{ rolsuper: boolean; rolbypassrls: boolean }>(
      "SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user",
    );
    if (role.rows[0]?.rolsuper || role.rows[0]?.rolbypassrls) {
      console.warn(
        "WARNING: this database user is a superuser or has BYPASSRLS. Row-Level Security will NOT " +
          "separate firms for this user. Run the app as a normal user (see README).",
      );
    }
    // Only one migrate runs at a time. Others wait here, then skip the files it applied.
    await client.query("SELECT pg_advisory_lock($1)", [MIGRATE_LOCK]);
    await client.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
    );
    const done = new Set(
      (await client.query<{ name: string }>("SELECT name FROM schema_migrations")).rows.map((r) => r.name),
    );
    const pending = fs.readdirSync(DIR).filter((f) => f.endsWith(".sql") && !done.has(f)).sort();
    // One file at a time, in order: each waits for the one before it.
    await pending.reduce(async (before, file) => {
      await before;
      await applyFile(client, file);
      applied.push(file);
    }, Promise.resolve());
    if (await addVectors(client)) applied.push("vector search");
  } finally {
    await client.end();
  }
  return applied;
}

async function runFromCommandLine(url: string): Promise<void> {
  try {
    const applied = await migrate(url);
    console.log(applied.length ? `Applied: ${applied.join(", ")}` : "Database is up to date.");
  } catch (err) {
    const e = err as { code?: string; message?: string };
    console.error("Migration failed:", e?.code ?? "", e?.message || err);
    process.exit(1);
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]).endsWith(path.join("scripts", "migrate.ts"));
if (isMain) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is not set.");
    process.exit(1);
  }
  void runFromCommandLine(url);
}
