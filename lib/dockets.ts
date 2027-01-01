import "server-only";
import { requireMatter, requireVault } from "./access";
import { audit } from "./audit";
import { caseLawConfigured, caseUrl, clFetch } from "./courtlistener";
import { isUuid, query, withOrg, type Db } from "./db";
import { safeFilename } from "./docx";
import { BAD_REQUEST, FORBIDDEN, HttpError, NOT_FOUND, notFound, str } from "./errors";
import { enqueue } from "./jobs";
import { canLead } from "./matters";
import { notify } from "./notifications";
import type { Role } from "./roles";
import { ingestBuffer } from "./vaults";

// Docket sync: link a matter to a federal case on CourtListener (RECAP, free). New docket
// entries and their free documents go into the matter's Vault, and the matter's team gets a
// notice. Paid PACER downloads are not used.

export const DOCKET_EVERY_MS = 21_600_000; // every 6 hours
const FIRST_IMPORT = 10;
const DOCS_PER_ENTRY = 5;
const MAX_PAGES = 5;
const MAX_PDF_BYTES = 52_428_800; // 50 MB
const TIMEOUT_MS = 60_000;
const DESC_MAX = 2_000;
const NAME_DESC = 60;
const INPUT_MAX = 300;
const ERROR_MAX = 500;
const RECENT = 8;
const FORBIDDEN_STATUS = 403;

// A CourtListener docket link. Matches "https://www.courtlistener.com/docket/68571705/acme-v-widget/"; rejects "https://www.courtlistener.com/opinion/1/".
// https://regex101.com/?flavor=javascript&regex=courtlistener%5C.com%5C%2Fdocket%5C%2F(%5Cd%2B)&flags=&testString=https%3A%2F%2Fwww.courtlistener.com%2Fdocket%2F68571705%2Facme-v-widget%2F%0Ahttps%3A%2F%2Fwww.courtlistener.com%2Fopinion%2F1%2F
const DOCKET_URL_RE = /courtlistener\.com\/docket\/(\d+)/;
// Only digits. Matches "68571705"; rejects "6857a".
// https://regex101.com/?flavor=javascript&regex=%5E%5Cd%2B%24&flags=&testString=68571705%0A6857a
const DIGITS_RE = /^\d+$/;
// A safe RECAP file path. Matches "recap/gov.uscourts.dcd.178502/gov.uscourts.dcd.178502.2.0.pdf"; rejects "recap/../x.pdf".
// https://regex101.com/?flavor=javascript&regex=%5Erecap%5C%2F%5BA-Za-z0-9._%5C%2F-%5D%2B%5C.pdf%24&flags=&testString=recap%2Fgov.uscourts.dcd.178502%2Fgov.uscourts.dcd.178502.2.0.pdf%0Arecap%2F..%2Fx.pdf
const RECAP_PATH_RE = /^recap\/[A-Za-z0-9._/-]+\.pdf$/;

export type DocketLink = {
  id: string;
  matter_id: string;
  vault_id: string;
  vault: string;
  cl_docket_id: string;
  court: string;
  docket_number: string;
  case_name: string;
  url: string;
  last_checked_at: Date | null;
  last_error: string | null;
  entries: { id: string; entry_number: number | null; filed_on: string | null; description: string; document_id: string | null; filename: string | null }[];
};

type RecapDoc = { description?: string; short_description?: string; document_number?: string | number; attachment_number?: number | null; is_available?: boolean; filepath_local?: string | null };
export type DocketEntry = { key: string; number: number | null; filedOn: string | null; description: string; docs: RecapDoc[] };

const storageBase = () => {
  const url = process.env.COURTLISTENER_STORAGE_URL || "https://storage.courtlistener.com";
  return url.endsWith("/") ? url.slice(0, -1) : url;
};

/** A docket id from a CourtListener link or a bare number. */
export function docketIdFrom(input: string): string {
  const s = input.trim();
  const fromUrl = DOCKET_URL_RE.exec(s);
  if (fromUrl) return fromUrl[1];
  if (DIGITS_RE.test(s)) return s;
  throw new HttpError(BAD_REQUEST, "Paste a CourtListener docket link, like https://www.courtlistener.com/docket/68571705/...");
}

const entryKey = (n: number | null, filedOn: string | null, description: string) => (n !== null ? `n:${n}` : `d:${filedOn ?? ""}:${description.slice(0, NAME_DESC)}`);

type ApiEntry = { entry_number?: number | null; date_filed?: string | null; description?: string; recap_documents?: RecapDoc[] };

/** The docket's newest entries, from the docket entries API, or from RECAP search if that API is not open to this token. */
export async function fetchEntries(docketId: string): Promise<DocketEntry[]> {
  const first = `/api/rest/v4/docket-entries/?docket=${docketId}&order_by=-date_filed`;
  const pages = await Array.from({ length: MAX_PAGES }).reduce<Promise<{ next: string | null; rows: ApiEntry[]; denied: boolean }>>(
    async (prev) => {
      const acc = await prev;
      if (!acc.next || acc.denied) return acc;
      const res = await clFetch(acc.next).then(
        (r) => r,
        (err: Error) => {
          if (err.message.includes(String(FORBIDDEN_STATUS))) return null;
          throw err;
        },
      );
      if (!res) return { ...acc, denied: true };
      const data = (await res.json()) as { next?: string | null; results?: ApiEntry[] };
      return { next: data.next ? new URL(data.next).pathname + new URL(data.next).search : null, rows: [...acc.rows, ...(data.results ?? [])], denied: false };
    },
    Promise.resolve({ next: first, rows: [], denied: false }),
  );
  if (pages.denied) return searchEntries(docketId);
  return pages.rows.map((e) => {
    const description = (e.description ?? "").slice(0, DESC_MAX);
    const n = typeof e.entry_number === "number" ? e.entry_number : null;
    const filedOn = e.date_filed ?? null;
    return { key: entryKey(n, filedOn, description), number: n, filedOn, description, docs: e.recap_documents ?? [] };
  });
}

type SearchDoc = RecapDoc & { entry_number?: number | null; entry_date_filed?: string | null };

async function searchEntries(docketId: string): Promise<DocketEntry[]> {
  const params = new URLSearchParams({ type: "r", q: `docket_id:${docketId}`, order_by: "entry_date_filed desc" });
  const data = (await (await clFetch(`/api/rest/v4/search/?${params}`)).json()) as { results?: { recap_documents?: SearchDoc[] }[] };
  const docs = (data.results ?? []).flatMap((r) => r.recap_documents ?? []);
  const byKey = docs.reduce<Map<string, DocketEntry>>((map, d) => {
    const n = typeof d.entry_number === "number" ? d.entry_number : null;
    const description = (d.description ?? d.short_description ?? "").slice(0, DESC_MAX);
    const filedOn = d.entry_date_filed ? d.entry_date_filed.slice(0, "YYYY-MM-DD".length) : null;
    const key = entryKey(n, filedOn, description);
    const had = map.get(key);
    return new Map(map).set(key, had ? { ...had, docs: [...had.docs, d] } : { key, number: n, filedOn, description, docs: [d] });
  }, new Map());
  return [...byKey.values()];
}

async function download(path: string): Promise<Buffer | null> {
  if (!RECAP_PATH_RE.test(path) || path.includes("..")) return null;
  const res = await fetch(`${storageBase()}/${path}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) return null;
  const data = Buffer.from(await res.arrayBuffer());
  return data.length > MAX_PDF_BYTES ? null : data;
}

// ---------------------------------------------------------------------------
// Linking
// ---------------------------------------------------------------------------

/** Checks a new link: an open matter, and edit access to a Vault under it. Returns the Vault. */
async function checkLink(db: Db, userId: string, matterId: string, body: Record<string, unknown>): Promise<string> {
  const matter = await requireMatter(db, userId, matterId);
  if (matter.status !== "open") throw new HttpError(BAD_REQUEST, "This matter is closed.");
  const vaultId = str(body.vaultId, "Vault", INPUT_MAX);
  await requireVault(db, userId, vaultId, "edit");
  const v = await db.query<{ matter_id: string | null }>("SELECT matter_id FROM vaults WHERE id = $1", [vaultId]);
  if (v.rows[0]?.matter_id !== matterId) throw new HttpError(BAD_REQUEST, "Pick a Vault filed under this matter.");
  return vaultId;
}

/** Link a matter to a CourtListener docket. New filings go into one of the matter's Vaults. */
export async function linkDocket(orgId: string, userId: string, matterId: string, body: Record<string, unknown>): Promise<string> {
  if (!caseLawConfigured()) throw new HttpError(BAD_REQUEST, "Docket sync needs a CourtListener token. Ask your Whitlock admin to set COURTLISTENER_TOKEN.");
  await withOrg(orgId, (db) => checkLink(db, userId, matterId, body));
  const docketId = docketIdFrom(str(body.docket, "Docket", INPUT_MAX));
  const found = await clFetch(`/api/rest/v4/dockets/${docketId}/`).catch((err) => {
    throw err instanceof HttpError && err.status === NOT_FOUND ? new HttpError(NOT_FOUND, "CourtListener has no docket with that number. Please check the link.") : err;
  });
  const d = (await found.json()) as { case_name?: string; docket_number?: string; court_id?: string; absolute_url?: string };
  const id = await withOrg(orgId, async (db) => {
    // Checked again, because CourtListener can take a while to answer.
    const vaultId = await checkLink(db, userId, matterId, body);
    const r = await db.query<{ id: string }>(
      `INSERT INTO docket_links (org_id, matter_id, vault_id, cl_docket_id, court, docket_number, case_name, url, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (org_id, matter_id, cl_docket_id) DO UPDATE SET vault_id = $3 RETURNING id`,
      [orgId, matterId, vaultId, docketId, d.court_id ?? "", d.docket_number ?? "", d.case_name ?? `Docket ${docketId}`, d.absolute_url ? caseUrl(d.absolute_url) : "", userId],
    );
    await audit(db, orgId, userId, "docket.linked", d.case_name ?? docketId, { matterId, docketId, vaultId });
    return r.rows[0].id;
  });
  await enqueue("docket-sync", orgId, { linkId: id }, { uniqueKey: `docket-now:${id}`, maxAttempts: 1 });
  return id;
}

async function linkFor(db: Db, userId: string, linkId: string): Promise<{ matter_id: string; created_by: string | null; case_name: string }> {
  const r = isUuid(linkId) ? await db.query<{ matter_id: string; created_by: string | null; case_name: string }>("SELECT matter_id, created_by, case_name FROM docket_links WHERE id = $1", [linkId]) : null;
  const link = r?.rows[0];
  if (!link) throw notFound("Docket");
  await requireMatter(db, userId, link.matter_id);
  return link;
}

export async function unlinkDocket(db: Db, orgId: string, userId: string, role: Role, linkId: string): Promise<void> {
  const link = await linkFor(db, userId, linkId);
  if (link.created_by !== userId && !(await canLead(db, userId, role, link.matter_id))) throw new HttpError(FORBIDDEN, "Only the person who linked it or a matter lead can remove it.");
  await db.query("DELETE FROM docket_links WHERE id = $1", [linkId]);
  await audit(db, orgId, userId, "docket.unlinked", link.case_name, { linkId, matterId: link.matter_id });
}

export async function checkNow(db: Db, orgId: string, userId: string, linkId: string): Promise<void> {
  await linkFor(db, userId, linkId);
  await enqueue("docket-sync", orgId, { linkId }, { uniqueKey: `docket-now:${linkId}`, maxAttempts: 1 });
}

export async function docketsFor(db: Db, matterId: string): Promise<DocketLink[]> {
  const links = await db.query<Omit<DocketLink, "entries">>(
    `SELECT l.id, l.matter_id, l.vault_id, v.name AS vault, l.cl_docket_id::text, l.court, l.docket_number, l.case_name, l.url, l.last_checked_at, l.last_error
       FROM docket_links l JOIN vaults v ON v.id = l.vault_id WHERE l.matter_id = $1 ORDER BY l.created_at`,
    [matterId],
  );
  return links.rows.reduce<Promise<DocketLink[]>>(async (prev, l) => {
    const acc = await prev;
    const entries = await db.query<DocketLink["entries"][number]>(
      `SELECT e.id, e.entry_number, to_char(e.filed_on, 'YYYY-MM-DD') AS filed_on, e.description, e.document_id, d.filename
         FROM docket_entries e LEFT JOIN documents d ON d.id = e.document_id
        WHERE e.link_id = $1 ORDER BY e.filed_on DESC NULLS LAST, e.entry_number DESC NULLS LAST LIMIT $2`,
      [l.id, RECENT],
    );
    return [...acc, { ...l, entries: entries.rows }];
  }, Promise.resolve([]));
}

// ---------------------------------------------------------------------------
// Syncing
// ---------------------------------------------------------------------------

type LinkRow = { id: string; matter_id: string; vault_id: string; cl_docket_id: string; docket_number: string; case_name: string; created_by: string | null; status: string; seen: number };

async function importDocs(orgId: string, link: LinkRow, entry: DocketEntry): Promise<string | null> {
  const userId = link.created_by;
  if (!userId) return null;
  const docs = entry.docs.filter((d) => d.is_available && d.filepath_local).slice(0, DOCS_PER_ENTRY);
  const ids = await docs.reduce<Promise<string[]>>(async (prev, d) => {
    const acc = await prev;
    const data = await download(d.filepath_local ?? "");
    if (!data) return acc;
    const part = d.attachment_number ? `-${d.attachment_number}` : "";
    const what = (d.short_description || d.description || entry.description).slice(0, NAME_DESC).trim();
    const filename = safeFilename(`${link.docket_number || "Docket"} - ${entry.number ?? "entry"}${part} - ${what}`, ".pdf");
    const r = await ingestBuffer({ orgId, userId, vaultId: link.vault_id, filename, data, skipExact: true });
    return r.documentId ? [...acc, r.documentId] : acc;
  }, Promise.resolve([]));
  return ids[0] ?? null;
}

/** Check one docket for new entries, import their free documents, and tell the matter's team. */
export async function syncDocket(orgId: string, linkId: string): Promise<number> {
  const link = await withOrg(orgId, async (db) => {
    const r = await db.query<LinkRow>(
      `SELECT l.id, l.matter_id, l.vault_id, l.cl_docket_id::text, l.docket_number, l.case_name, l.created_by, m.status,
              (SELECT count(*)::int FROM docket_entries e WHERE e.link_id = l.id) AS seen
         FROM docket_links l JOIN matters m ON m.id = l.matter_id WHERE l.id = $1`,
      [linkId],
    );
    return r.rows[0] ?? null;
  });
  if (!link || link.status !== "open") return 0;
  try {
    const entries = await fetchEntries(link.cl_docket_id);
    const known = await withOrg(orgId, async (db) => new Set((await db.query<{ entry_key: string }>("SELECT entry_key FROM docket_entries WHERE link_id = $1", [linkId])).rows.map((r) => r.entry_key)));
    const fresh = entries.filter((e) => !known.has(e.key)).sort((a, b) => (a.filedOn ?? "").localeCompare(b.filedOn ?? "") || (a.number ?? 0) - (b.number ?? 0));
    const firstSync = link.seen === 0;
    const importFrom = firstSync ? Math.max(fresh.length - FIRST_IMPORT, 0) : 0;
    await fresh.reduce(async (prev, e, i) => {
      await prev;
      const documentId = i >= importFrom ? await importDocs(orgId, link, e) : null;
      await withOrg(orgId, (db) =>
        db.query(
          `INSERT INTO docket_entries (org_id, link_id, entry_key, entry_number, filed_on, description, document_id) VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (link_id, entry_key) DO NOTHING`,
          [orgId, linkId, e.key, e.number, e.filedOn, e.description, documentId],
        ),
      );
    }, Promise.resolve());
    await withOrg(orgId, async (db) => {
      await db.query("UPDATE docket_links SET last_checked_at = now(), last_error = NULL WHERE id = $1", [linkId]);
      if (firstSync || !fresh.length) return;
      const team = await db.query<{ user_id: string }>(
        `SELECT user_id FROM matter_members WHERE matter_id = $1
         UNION SELECT $2::uuid WHERE $2::uuid IS NOT NULL
         EXCEPT SELECT user_id FROM walls WHERE matter_id = $1`,
        [link.matter_id, link.created_by],
      );
      const latest = fresh[fresh.length - 1];
      await notify(
        db,
        orgId,
        team.rows.map((t) => t.user_id),
        {
          kind: "docket",
          title: `${fresh.length === 1 ? "New filing" : `${fresh.length} new filings`} in ${link.case_name}`,
          body: `${latest.number !== null ? `No. ${latest.number}: ` : ""}${latest.description.slice(0, ERROR_MAX)}`,
          link: `/matters/${link.matter_id}?view=work#dockets`,
        },
        process.env.APP_URL ?? "",
      );
    });
    return fresh.length;
  } catch (err) {
    await withOrg(orgId, (db) => db.query("UPDATE docket_links SET last_checked_at = now(), last_error = $2 WHERE id = $1", [linkId, (err as Error).message.slice(0, ERROR_MAX)]));
    throw err;
  }
}

/** Every linked docket in every firm, a few times a day. One failing docket does not stop the rest. */
export async function docketJob(): Promise<void> {
  if (!caseLawConfigured()) return;
  const firms = await query<{ id: string }>("SELECT id FROM organizations WHERE delete_after IS NULL");
  await firms.reduce(async (prev, f) => {
    await prev;
    const links = await withOrg(f.id, async (db) => (await db.query<{ id: string }>("SELECT id FROM docket_links")).rows);
    await links.reduce(async (p, l) => {
      await p;
      await syncDocket(f.id, l.id).then(
        () => undefined,
        () => undefined,
      );
    }, Promise.resolve());
  }, Promise.resolve());
}
