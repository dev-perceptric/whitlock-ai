// Loads US court opinions into Whitlock's case library from CourtListener's public bulk
// files (docs/CASE-LIBRARY.md). The files are read as a stream and never saved to disk:
// only the courts asked for are kept.
//
// Usage: node scripts/load-cases.ts [courts]     (reads DATABASE_URL)
//   courts: ids separated by commas or spaces, or "appeals" for the Supreme Court and
//   every federal court of appeals (the default). Running it again brings the same courts up to date.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import pg from "pg";

const bucket = () => process.env.CASES_BULK_URL || "https://com-courtlistener-storage.s3-us-west-2.amazonaws.com";
const PREFIX = "bulk-data";
/** Listed in the order they are read. */
const FILES = ["courts", "dockets", "opinion-clusters", "citations", "opinions"] as const;
type BulkFile = (typeof FILES)[number];

export const APPEALS = ["scotus", "ca1", "ca2", "ca3", "ca4", "ca5", "ca6", "ca7", "ca8", "ca9", "ca10", "ca11", "cadc", "cafc"];

const CASE_BATCH = 1000;
const OPINION_BATCH = 100;
/** Postgres refuses a search column over 1 MB. This many characters stays well under it. */
const WORDS_CHARS = 300_000;
const TRIES = 30;
const RETRY_MS = 10_000;
const REPORT_MS = 60_000;
const LOAD_LOCK = 734_105_212;
const DAY_CHARS = 10;
const GB = 1e9;

const log = (text: string) => console.log(`${new Date().toISOString().slice(11, 19)} ${text}`);

// --- Reading the files ---------------------------------------------------------------

const QUOTE = 34;
const COMMA = 44;
const NEWLINE = 10;
const BACKSLASH = 92;
const NEAR = 48;

/** One row of a bulk file. `get` returns "" for an empty or missing value. */
export type Row = { get: (column: string) => string };

/** The closing quote of a value that starts at `from`. -1 when it is not in the buffer yet. */
function closingQuote(buf: Buffer, from: number): number {
  let at = from;
  for (;;) {
    // Most values are short, and a plain loop beats a native call for those.
    const near = Math.min(at + NEAR, buf.length);
    while (at < near && buf[at] !== QUOTE) at += 1;
    if (at === near) at = buf.indexOf(QUOTE, at);
    if (at < 0 || at >= buf.length) return -1;
    let slashes = 0;
    while (at - 1 - slashes >= from && buf[at - 1 - slashes] === BACKSLASH) slashes += 1;
    if (slashes % 2 === 0) return at;
    at += 1;
  }
}

/**
 * Reads CourtListener's CSV: every value is in quotes, a missing one is empty, and a quote or
 * backslash inside a value has a backslash before it. Calls `onRow` for each row, which may
 * return a promise to slow the stream down.
 */
export async function readRows(chunks: AsyncIterable<Buffer>, onRow: (row: Row) => void | Promise<void>): Promise<number> {
  let columns: Map<string, number> | null = null;
  let held: Buffer[] = [];
  let heldBytes = 0;
  let wait = 0;
  let count = 0;

  const drain = async (buf: Buffer): Promise<number> => {
    let done = 0;
    for (;;) {
      const starts: number[] = [];
      const ends: number[] = [];
      let at = done;
      let whole = false;
      while (at < buf.length) {
        if (buf[at] === QUOTE) {
          const close = closingQuote(buf, at + 1);
          if (close < 0) break;
          starts.push(at + 1);
          ends.push(close);
          at = close + 1;
        } else {
          starts.push(at);
          while (at < buf.length && buf[at] !== COMMA && buf[at] !== NEWLINE) at += 1;
          ends.push(at);
        }
        if (at >= buf.length) break;
        at += 1;
        if (buf[at - 1] === NEWLINE) {
          whole = true;
          break;
        }
      }
      if (!whole) return done;
      done = at;
      const value = (i: number) => {
        const s = buf.toString("utf8", starts[i], ends[i]);
        // A backslash and the character it protects. Matches "\\"" and "\\\\"; rejects "a/b".
        // https://regex101.com/?regex=%5C%5C%28%5B%22%5C%5C%5D%29&flags=g&testString=say%20%5C%22hi%5C%22%0Aa%2Fb
        return s.includes("\\") ? s.replace(/\\(["\\])/g, "$1") : s;
      };
      if (!columns) {
        columns = new Map(starts.map((_, i) => [value(i), i]));
        continue;
      }
      const known = columns;
      if (starts.length !== known.size) throw new Error(`A row has ${starts.length} values, not ${known.size}. The file's format may have changed.`);
      count += 1;
      const slow = onRow({
        get: (column) => {
          const i = known.get(column);
          if (i === undefined) throw new Error(`The file has no "${column}" column. Its format may have changed.`);
          return value(i);
        },
      });
      if (slow) await slow;
    }
  };

  for await (const chunk of chunks) {
    held.push(chunk);
    heldBytes += chunk.length;
    // A long opinion spans many chunks. Waiting until the buffer doubles keeps this from reading it over and over.
    if (heldBytes < wait) continue;
    const buf = held.length === 1 ? chunk : Buffer.concat(held, heldBytes);
    const rest = buf.subarray(await drain(buf));
    held = rest.length ? [rest] : [];
    heldBytes = rest.length;
    wait = rest.length + rest.length;
  }
  const last = Buffer.concat(held, heldBytes);
  const left = last.subarray(await drain(last));
  if (left.length) throw new Error("The file ended in the middle of a row.");
  return count;
}

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** The bytes of a file. A dropped connection picks up where it stopped. */
async function* download(url: string): AsyncGenerator<Uint8Array> {
  let at = 0;
  let total = Infinity;
  let failures = 0;
  while (at < total) {
    try {
      const res = await fetch(url, { headers: { Range: `bytes=${at}-` } });
      if (!res.ok || !res.body) throw new Error(`${url} returned ${res.status}.`);
      const size = Number(res.headers.get("content-range")?.split("/")[1] ?? res.headers.get("content-length"));
      if (!size) throw new Error(`${url} did not say how long it is.`);
      total = size;
      for await (const part of res.body as unknown as AsyncIterable<Uint8Array>) {
        at += part.length;
        failures = 0;
        yield part;
      }
    } catch (err) {
      failures += 1;
      if (failures >= TRIES) throw err;
      log(`Connection lost at ${(at / GB).toFixed(2)} GB, trying again: ${(err as Error).message}`);
      await pause(RETRY_MS);
    }
  }
}

const has = (program: string) => (process.env.PATH ?? "").split(":").some((dir) => fs.existsSync(path.join(dir, program)));

/** The unpacked contents of one bulk file. */
async function* unpacked(file: BulkFile, snapshot: string): AsyncGenerator<Buffer> {
  const url = `${bucket()}/${PREFIX}/${file}-${snapshot}.csv.bz2`;
  // lbzip2 uses every core. bunzip2 is always there and uses one.
  const fast = has("lbzip2");
  const child = spawn(fast ? "lbzip2" : "bunzip2", fast ? ["-d", "-c"] : ["-c"], { stdio: ["pipe", "pipe", "inherit"] });
  const ended = new Promise<number | null>((done, fail) => child.once("error", fail).once("close", done));
  ended.catch(() => {});
  let problem: unknown = null;
  child.stdin.on("error", (err) => (problem ??= err));
  const feed = (async () => {
    let bytes = 0;
    let next = Date.now() + REPORT_MS;
    for await (const part of download(url)) {
      if (problem) return;
      if (!child.stdin.write(part)) await Promise.race([new Promise((done) => child.stdin.once("drain", done)), ended]);
      bytes += part.length;
      if (Date.now() > next) {
        log(`  ${file}: ${(bytes / GB).toFixed(1)} GB read`);
        next = Date.now() + REPORT_MS;
      }
    }
    child.stdin.end();
  })().catch((err) => {
    problem ??= err;
    child.kill();
  });
  try {
    for await (const chunk of child.stdout) yield chunk as Buffer;
    await feed;
    const code = await ended;
    if (problem) throw problem;
    if (code !== 0) throw new Error(`Could not unpack ${file} (exit ${code}).`);
  } finally {
    child.kill();
  }
}

/** The newest date for which every file is there. */
export async function newestSnapshot(): Promise<string> {
  const dates = await Promise.all(
    FILES.map(async (file) => {
      const res = await fetch(`${bucket()}/?list-type=2&prefix=${PREFIX}/${file}-2`);
      if (!res.ok) throw new Error(`The list of bulk files returned ${res.status}.`);
      // The date in a file's name. Matches "2026-09-30" in "opinions-2026-09-30.csv.bz2"; rejects "2026-09".
      // https://regex101.com/?regex=%5Cd%7B4%7D-%5Cd%7B2%7D-%5Cd%7B2%7D%28%3F%3D%5C.csv%5C.bz2%29&flags=g&testString=opinions-2026-09-30.csv.bz2%0Aopinions-2026-09.csv.bz2
      return new Set((await res.text()).match(/\d{4}-\d{2}-\d{2}(?=\.csv\.bz2)/g) ?? []);
    }),
  );
  const shared = [...dates[0]].filter((d) => dates.every((set) => set.has(d))).sort();
  if (!shared.length) throw new Error("No complete set of bulk files was found.");
  return shared[shared.length - 1];
}

// --- Cleaning the values -------------------------------------------------------------

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", sect: "§", para: "¶", mdash: "—", ndash: "–", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", hellip: "…" };
const HEX = 16;
const MAX_CODE = 0x10ffff;

function entity(whole: string, name: string): string {
  if (name[0] !== "#") return ENTITIES[name.toLowerCase()] ?? whole;
  const code = name[1]?.toLowerCase() === "x" ? parseInt(name.slice(2), HEX) : Number(name.slice(1));
  return code > 0 && code <= MAX_CODE ? String.fromCodePoint(code) : whole;
}

/** Takes out every tag, again and again until none is left: removing one can join the halves of another. */
function withoutTags(markup: string): string {
  let text = markup;
  let before: string;
  do {
    before = text;
    // A tag, or one the text cuts off. Matches "<em>", "</a>" and "<scr" at the end; rejects "a < b".
    // https://regex101.com/?regex=%3C%5B%5C%2F%21%3Fa-zA-Z%5D%5B%5E%3E%5D*%28%3F%3A%3E%7C%24%29&flags=g&testString=%3Cem%3E%0A%3C%2Fa%3E%0Aa%20%3C%20b
    text = text.replace(/<[/!?a-zA-Z][^>]*(?:>|$)/g, "");
  } while (text !== before);
  return text;
}

/** The words of an opinion saved as HTML or XML. */
export function plainText(markup: string): string {
  // Tags that end a line. Matches "</p>" and "<br/>"; rejects "<em>".
  // https://regex101.com/?regex=%3C%5C%2F%28%3F%3Ap%7Cdiv%7Ch%5B1-6%5D%7Cli%7Cblockquote%7Cauthor%7Cpre%7Ctr%29%3E%7C%3Cbr%5Cs*%5C%2F%3F%3E&flags=gi&testString=%3C%2Fp%3E%0A%3Cbr%2F%3E%0A%3Cem%3E
  const lines = markup.replace(/<\/(?:p|div|h[1-6]|li|blockquote|author|pre|tr)>|<br\s*\/?>/gi, "\n");
  return withoutTags(lines)
    // A character written as a code. Matches "&sect;" and "&#167;"; rejects "AT&T".
    // https://regex101.com/?regex=%26%28%23x%3F%5B0-9a-f%5D%2B%7C%5Ba-z%5D%2B%29%3B&flags=gi&testString=%26sect%3B%0A%26%23167%3B%0AAT%26T
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, entity)
    // Three or more line ends in a row, with spaces between. Matches "\n \n\n"; rejects "\n\n".
    // https://regex101.com/?regex=%5Cn%5B%20%5Ct%5D*%28%3F%3A%5Cn%5B%20%5Ct%5D*%29%7B2%2C%7D&flags=g&testString=a%0A%0A%0Ab
    .replace(/\n[ \t]*(?:\n[ \t]*){2,}/g, "\n\n")
    .trim();
}

const MARKUP = ["html_with_citations", "xml_harvard", "html_columbia", "html_lawbox", "html_anon_2020", "html"];

/** The best text the row has. Postgres cannot store the zero character. */
function opinionText(row: Row): string {
  const plain = row.get("plain_text").trim();
  const text = plain || MARKUP.reduce((found, column) => found || plainText(row.get(column)), "");
  return text.replaceAll("\0", "");
}

/** "410 U.S. 113" becomes "410|us|113". lib/case-library.ts makes the same key. */
export const citationKey = (volume: string, reporter: string, page: string): string =>
  // Anything but letters and digits. Matches the dots and space in "U. S."; rejects "us2d".
  // https://regex101.com/?regex=%5B%5Ea-z0-9%5D&flags=g&testString=u.%20s.%0Aus2d
  `${volume}|${reporter.toLowerCase().replace(/[^a-z0-9]/g, "")}|${page}`.toLowerCase();

const isDay = (s: string) => s.length === DAY_CHARS;

// --- Loading ---------------------------------------------------------------------------

/** Collects rows and writes them a batch at a time. */
function batches<T>(size: number, write: (rows: T[]) => Promise<void>) {
  let rows: T[] = [];
  const flush = async () => {
    const full = rows;
    rows = [];
    if (full.length) await write(full);
  };
  return {
    add: (row: T): void | Promise<void> => {
      rows.push(row);
      if (rows.length >= size) return flush();
    },
    flush,
  };
}

type Case = { id: string; court: string; name: string; slug: string; decided: string | null; cited: number; status: string };
type Cite = { key: string; cluster: string; label: string; kind: number };
type Opinion = { id: string; cluster: string; kind: string; modified: string; text: string };

const pick = <T, K extends keyof T>(rows: T[], key: K) => rows.map((r) => r[key]);

async function saveCases(db: pg.Client, rows: Case[], snapshot: string): Promise<void> {
  await db.query(
    `INSERT INTO case_library_clusters (id, court, name, slug, decided, cited_by, status, snapshot)
     SELECT *, $8::date FROM unnest($1::bigint[], $2::text[], $3::text[], $4::text[], $5::date[], $6::int[], $7::text[])
     ON CONFLICT (id) DO UPDATE SET court = EXCLUDED.court, name = EXCLUDED.name, slug = EXCLUDED.slug, decided = EXCLUDED.decided,
       cited_by = EXCLUDED.cited_by, status = EXCLUDED.status, snapshot = EXCLUDED.snapshot`,
    [pick(rows, "id"), pick(rows, "court"), pick(rows, "name"), pick(rows, "slug"), pick(rows, "decided"), pick(rows, "cited"), pick(rows, "status"), snapshot],
  );
}

async function saveCites(db: pg.Client, rows: Cite[]): Promise<void> {
  await db.query(
    `INSERT INTO case_library_citations (key, cluster_id, label, kind)
     SELECT * FROM unnest($1::text[], $2::bigint[], $3::text[], $4::int[]) ON CONFLICT DO NOTHING`,
    [pick(rows, "key"), pick(rows, "cluster"), pick(rows, "label"), pick(rows, "kind")],
  );
}

/** Saves opinions. One that has not changed since the last load is left alone. */
async function saveOpinions(db: pg.Client, rows: Opinion[]): Promise<void> {
  await db.query(
    `INSERT INTO case_library_opinions (id, cluster_id, kind, court, decided, cited_by, modified, text, words)
     SELECT n.id, n.cluster_id, n.kind, c.court, c.decided, c.cited_by, n.modified, n.text,
            setweight(to_tsvector('english', c.name), 'A') || to_tsvector('english', left(n.text, ${WORDS_CHARS}))
       FROM unnest($1::bigint[], $2::bigint[], $3::text[], $4::text[], $5::text[]) AS n(id, cluster_id, kind, modified, text)
       JOIN case_library_clusters c ON c.id = n.cluster_id
     ON CONFLICT (id) DO UPDATE SET cluster_id = EXCLUDED.cluster_id, kind = EXCLUDED.kind, court = EXCLUDED.court, decided = EXCLUDED.decided,
       cited_by = EXCLUDED.cited_by, modified = EXCLUDED.modified, text = EXCLUDED.text, words = EXCLUDED.words
     WHERE case_library_opinions.modified <> EXCLUDED.modified`,
    [pick(rows, "id"), pick(rows, "cluster"), pick(rows, "kind"), pick(rows, "modified"), pick(rows, "text")],
  );
}

/** Court ids from the command line. */
export function courtsFrom(text: string): string[] {
  const ids = text.toLowerCase().split(",").flatMap((part) => part.split(" ")).filter(Boolean);
  return [...new Set((ids.length ? ids : ["appeals"]).flatMap((id) => (id === "appeals" ? APPEALS : [id])))];
}

export async function loadCases(connectionString: string, courts: string[]): Promise<void> {
  const db = new pg.Client({ connectionString, ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined });
  await db.connect();
  try {
    const lock = await db.query<{ ok: boolean }>("SELECT pg_try_advisory_lock($1) AS ok", [LOAD_LOCK]);
    if (!lock.rows[0].ok) throw new Error("Cases are already being loaded.");
    const snapshot = await newestSnapshot();
    log(`Loading ${courts.join(", ")} from the ${snapshot} files.`);

    const names = new Map<string, string>();
    await readRows(unpacked("courts", snapshot), (row) => void names.set(row.get("id"), row.get("full_name")));
    const unknown = courts.filter((c) => !names.has(c));
    if (unknown.length) throw new Error(`No court has the id ${unknown.join(", ")}.`);

    const wanted = new Set(courts);
    const courtOf = new Map<number, string>();
    await readRows(unpacked("dockets", snapshot), (row) => {
      const court = row.get("court_id");
      if (wanted.has(court)) courtOf.set(Number(row.get("id")), courts[courts.indexOf(court)]);
    });
    log(`${courtOf.size} dockets are from these courts.`);

    const kept = new Set<number>();
    const cases = batches<Case>(CASE_BATCH, (rows) => saveCases(db, rows, snapshot));
    await readRows(unpacked("opinion-clusters", snapshot), (row) => {
      const court = courtOf.get(Number(row.get("docket_id")));
      // CourtListener hides some cases from search engines for privacy. Whitlock leaves them out.
      if (!court || row.get("blocked") === "t") return;
      kept.add(Number(row.get("id")));
      const day = row.get("date_filed");
      return cases.add({
        id: row.get("id"),
        court,
        name: row.get("case_name") || row.get("case_name_full") || row.get("case_name_short") || "Unnamed case",
        slug: row.get("slug"),
        decided: isDay(day) ? day : null,
        cited: Number(row.get("citation_count")) || 0,
        status: row.get("precedential_status"),
      });
    });
    await cases.flush();
    courtOf.clear();
    log(`${kept.size} cases saved.`);

    const cites = batches<Cite>(CASE_BATCH, (rows) => saveCites(db, rows));
    await readRows(unpacked("citations", snapshot), (row) => {
      if (!kept.has(Number(row.get("cluster_id")))) return;
      const [volume, reporter, page] = [row.get("volume"), row.get("reporter"), row.get("page")];
      return cites.add({ key: citationKey(volume, reporter, page), cluster: row.get("cluster_id"), label: `${volume} ${reporter} ${page}`, kind: Number(row.get("type")) || 0 });
    });
    await cites.flush();
    log("Citations saved.");

    // Building the search index once at the end of a first load is much faster than growing it row by row.
    const first = !(await db.query("SELECT 1 FROM case_library_opinions LIMIT 1")).rows.length;
    if (first) await db.query("DROP INDEX IF EXISTS case_library_opinions_words_idx");
    let saved = 0;
    const opinions = batches<Opinion>(OPINION_BATCH, (rows) => saveOpinions(db, rows));
    await readRows(unpacked("opinions", snapshot), (row) => {
      if (!kept.has(Number(row.get("cluster_id")))) return;
      const text = opinionText(row);
      if (!text) return;
      saved += 1;
      return opinions.add({ id: row.get("id"), cluster: row.get("cluster_id"), kind: row.get("type"), modified: row.get("date_modified"), text });
    });
    await opinions.flush();
    log(`${saved} opinions saved. Building the search index.`);

    // Cases that CourtListener has since removed or merged. Their citations and opinions go with them.
    await db.query("DELETE FROM case_library_clusters WHERE court = ANY($1) AND snapshot <> $2", [courts, snapshot]);
    await db.query("SET maintenance_work_mem = '512MB'");
    await db.query("CREATE INDEX IF NOT EXISTS case_library_opinions_words_idx ON case_library_opinions USING gin(words)");
    await db.query("ANALYZE case_library_clusters, case_library_citations, case_library_opinions");
    await db.query(
      `INSERT INTO case_library_courts (id, name, snapshot, opinions, loaded_at)
       SELECT n.id, n.name, $3::date, (SELECT count(*) FROM case_library_opinions o WHERE o.court = n.id), now()
         FROM unnest($1::text[], $2::text[]) AS n(id, name)
       ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, snapshot = EXCLUDED.snapshot, opinions = EXCLUDED.opinions, loaded_at = now()`,
      [courts, courts.map((c) => names.get(c)), snapshot],
    );
    const size = await db.query<{ bytes: string }>(
      "SELECT sum(pg_total_relation_size(relid)) AS bytes FROM pg_stat_user_tables WHERE relname LIKE 'case\\_library\\_%'",
    );
    log(`Done. The library takes ${(Number(size.rows[0].bytes) / GB).toFixed(1)} GB.`);
  } finally {
    await db.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is not set.");
    process.exit(1);
  }
  loadCases(url, courtsFrom(process.argv.slice(2).join(" "))).catch((err: Error) => {
    console.error("The cases were not loaded:", err.message);
    process.exit(1);
  });
}
