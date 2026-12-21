import "server-only";
import { isUuid, withOrg, type Db } from "./db";
import { audit } from "./audit";
import { AiError, draftSection, extractFacts, money, type DemandTone } from "./ai";
import { getDocumentPages } from "./vaults";

export const MATTER_STATUSES = ["intake", "records", "drafting", "sent", "settled", "closed"] as const;
export type MatterStatus = (typeof MATTER_STATUSES)[number];

export type Matter = {
  id: string;
  vault_id: string;
  title: string;
  client_name: string;
  incident: string;
  incident_date: string | null;
  state: string;
  insurer: string;
  claim_number: string;
  policy_limit: string | null;
  sol_date: string | null;
  status: MatterStatus;
  created_at: Date;
};

export type Fact = {
  id: string;
  document_id: string;
  filename: string;
  kind: "visit" | "bill" | "injury" | "event";
  event_date: string | null;
  provider: string;
  summary: string;
  amount: string | null;
  quote: string;
  page_no: number | null;
  needs_review: boolean;
  note: string;
};

// Dates come back as plain YYYY-MM-DD strings so they never shift with time zones.
function matterCols(t = "matters"): string {
  return `${t}.id, ${t}.vault_id, ${t}.title, ${t}.client_name, ${t}.incident,
    to_char(${t}.incident_date, 'YYYY-MM-DD') AS incident_date, ${t}.state, ${t}.insurer, ${t}.claim_number,
    ${t}.policy_limit::text AS policy_limit, to_char(${t}.sol_date, 'YYYY-MM-DD') AS sol_date, ${t}.status, ${t}.created_at`;
}

export async function getMatter(db: Db, matterId: string): Promise<Matter | null> {
  if (!isUuid(matterId)) return null;
  const r = await db.query<Matter>(`SELECT ${matterCols()} FROM matters WHERE id = $1`, [matterId]);
  return r.rows[0] ?? null;
}

export async function listMatters(db: Db) {
  const r = await db.query<Matter & { doc_count: number; fact_count: number; specials: string }>(
    `SELECT ${matterCols("m")},
            (SELECT count(*)::int FROM documents d WHERE d.vault_id = m.vault_id) AS doc_count,
            (SELECT count(*)::int FROM matter_facts f WHERE f.matter_id = m.id) AS fact_count,
            (SELECT COALESCE(sum(amount), 0)::text FROM matter_facts f WHERE f.matter_id = m.id AND f.kind = 'bill') AS specials
       FROM matters m ORDER BY m.created_at DESC`,
  );
  return r.rows;
}

export async function listFacts(db: Db, matterId: string): Promise<Fact[]> {
  const r = await db.query<Fact>(
    `SELECT f.id, f.document_id, d.filename, f.kind, to_char(f.event_date, 'YYYY-MM-DD') AS event_date, f.provider,
            f.summary, f.amount::text, f.quote, f.page_no, f.needs_review, f.note
       FROM matter_facts f JOIN documents d ON d.id = f.document_id
      WHERE f.matter_id = $1
      ORDER BY f.event_date NULLS LAST, f.created_at`,
    [matterId],
  );
  return r.rows;
}

/** Bills grouped by provider, biggest first. */
export function specialsByProvider(facts: Fact[]) {
  const map = new Map<string, { provider: string; total: number; count: number; first: string | null; last: string | null }>();
  for (const f of facts) {
    if (f.kind !== "bill" || f.amount === null) continue;
    const key = f.provider.trim() || "Unknown provider";
    const row = map.get(key) ?? { provider: key, total: 0, count: 0, first: null, last: null };
    row.total += Number(f.amount);
    row.count++;
    if (f.event_date && (!row.first || f.event_date < row.first)) row.first = f.event_date;
    if (f.event_date && (!row.last || f.event_date > row.last)) row.last = f.event_date;
    map.set(key, row);
  }
  return Array.from(map.values()).sort((a, b) => b.total - a.total);
}

export function specialsTotal(facts: Fact[]): number {
  return facts.reduce((n, f) => n + (f.kind === "bill" && f.amount !== null ? Number(f.amount) : 0), 0);
}

export const GAP_DAYS = 30;

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/**
 * Gaps in care: stretches longer than GAP_DAYS with no visit. Adjusters often use
 * these to argue an injury healed, so the lawyer should see and explain them.
 */
export function findGaps(facts: Fact[], incidentDate: string | null) {
  const dates = Array.from(
    new Set(facts.filter((f) => (f.kind === "visit" || f.kind === "injury") && f.event_date).map((f) => f.event_date!)),
  ).sort();
  if (incidentDate && dates.length && incidentDate < dates[0]) dates.unshift(incidentDate);
  const gaps: { from: string; to: string; days: number }[] = [];
  for (let i = 1; i < dates.length; i++) {
    const days = daysBetween(dates[i - 1], dates[i]);
    if (days > GAP_DAYS) gaps.push({ from: dates[i - 1], to: dates[i], days });
  }
  return gaps;
}

// ---------------------------------------------------------------------------
// Chronology extraction
// ---------------------------------------------------------------------------

const EXTRACT_BATCH = 3; // documents per request; the browser calls again until none are left

/** Read the next few unread documents and save their facts. Returns how many are left. */
export async function runExtractionBatch(orgId: string, userId: string, matterId: string) {
  const todo = await withOrg(orgId, async (db) => {
    const matter = await getMatter(db, matterId);
    if (!matter) return null;
    const docs = await db.query<{ id: string; filename: string }>(
      `SELECT d.id, d.filename FROM documents d
        WHERE d.vault_id = $1 AND d.status = 'ready'
          AND NOT EXISTS (SELECT 1 FROM matter_scans s WHERE s.matter_id = $2 AND s.document_id = d.id)
        ORDER BY d.created_at`,
      [matter.vault_id, matterId],
    );
    return { matter, docs: docs.rows };
  });
  if (!todo) return null;

  const batch = todo.docs.slice(0, EXTRACT_BATCH);
  let aiError: string | null = null;
  let factCount = 0;
  await Promise.all(
    batch.map(async (doc) => {
      try {
        const pages = await withOrg(orgId, (db) => getDocumentPages(db, doc.id));
        const { facts, note } = await extractFacts(doc.filename, pages);
        factCount += facts.length;
        await withOrg(orgId, async (db) => {
          // Re-reading a document replaces its old facts instead of adding duplicates.
          await db.query("DELETE FROM matter_facts WHERE matter_id = $1 AND document_id = $2", [matterId, doc.id]);
          if (facts.length) {
            await db.query(
              `INSERT INTO matter_facts (org_id, matter_id, document_id, kind, event_date, provider, summary, amount, quote, page_no, needs_review, note)
               SELECT $1, $2, $3, f.kind, f.event_date, f.provider, f.summary, f.amount, f.quote, f.page_no, f.needs_review, f.note
                 FROM unnest($4::text[], $5::date[], $6::text[], $7::text[], $8::numeric[], $9::text[], $10::int[], $11::bool[], $12::text[])
                   AS f(kind, event_date, provider, summary, amount, quote, page_no, needs_review, note)`,
              [
                orgId,
                matterId,
                doc.id,
                facts.map((f) => f.kind),
                facts.map((f) => f.date),
                facts.map((f) => f.provider),
                facts.map((f) => f.summary),
                facts.map((f) => f.amount),
                facts.map((f) => f.quote),
                facts.map((f) => f.page),
                facts.map((f) => f.needsReview),
                facts.map((f) => f.note),
              ],
            );
          }
          await saveScan(db, orgId, matterId, doc.id, "done", note);
        });
      } catch (err) {
        if (err instanceof AiError) aiError = err.message;
        else {
          console.error(err);
          await withOrg(orgId, (db) => saveScan(db, orgId, matterId, doc.id, "error", "Could not read this document."));
        }
      }
    }),
  );
  if (batch.length) {
    await withOrg(orgId, (db) =>
      audit(db, orgId, userId, "matter.chronology", todo.matter.title, { matterId, documents: batch.length, facts: factCount }),
    );
  }
  const remaining = aiError ? todo.docs.length : todo.docs.length - batch.length;
  return { processed: batch.length, remaining, error: aiError };
}

async function saveScan(db: Db, orgId: string, matterId: string, documentId: string, status: "done" | "error", note: string) {
  await db.query(
    `INSERT INTO matter_scans (org_id, matter_id, document_id, status, note) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (matter_id, document_id) DO UPDATE SET status = EXCLUDED.status, note = EXCLUDED.note, updated_at = now()`,
    [orgId, matterId, documentId, status, note],
  );
}

// ---------------------------------------------------------------------------
// Demand letters
// ---------------------------------------------------------------------------

export const DEMAND_SECTIONS = [
  {
    key: "liability",
    title: "Introduction and liability",
    guidance:
      "Introduce the firm's representation of the client, describe how the incident happened, and explain why the insured is at fault. Keep it to two or three paragraphs.",
  },
  {
    key: "treatment",
    title: "Injuries and treatment",
    guidance:
      "Tell the story of the client's injuries and medical care in date order, from the first visit to the latest one. Cite each visit or diagnosis.",
  },
  {
    key: "specials",
    title: "Medical specials",
    guidance:
      "List the medical bills by provider in a Markdown table with columns Provider, Dates, and Amount, citing each bill, then state the total. Use the exact amounts given.",
  },
  {
    key: "damages",
    title: "Pain, suffering, and daily life",
    guidance:
      "Explain the general damages: pain, limits on work and daily activities, and how long recovery has taken, based on the records. Cite the facts you use.",
  },
  {
    key: "demand",
    title: "Demand",
    guidance:
      "State the settlement demand amount, refer to the policy limit if known, and set a deadline of 30 days to respond. End with a short professional closing.",
  },
] as const;

export type DemandSection = {
  id: string;
  key: string;
  title: string;
  position: number;
  body: string;
  sources: string[]; // fact id for each [n], n = index + 1
  status: "empty" | "draft" | "approved";
  updated_at: Date;
};

/** Get the matter's demand, creating it (with empty sections) the first time. */
export async function ensureDemand(db: Db, orgId: string, userId: string, matterId: string) {
  let d = await db.query<{ id: string; amount: string | null; updated_at: Date }>(
    "SELECT id, amount::text, updated_at FROM demands WHERE matter_id = $1",
    [matterId],
  );
  if (!d.rows.length) {
    d = await db.query(
      `INSERT INTO demands (org_id, matter_id, created_by) VALUES ($1, $2, $3)
       ON CONFLICT (matter_id) DO UPDATE SET updated_at = demands.updated_at
       RETURNING id, amount::text, updated_at`,
      [orgId, matterId, userId],
    );
    const demandId = d.rows[0].id;
    for (const [i, s] of DEMAND_SECTIONS.entries()) {
      await db.query(
        `INSERT INTO demand_sections (org_id, demand_id, key, title, position) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (demand_id, key) DO NOTHING`,
        [orgId, demandId, s.key, s.title, i],
      );
    }
  }
  const sections = await db.query<DemandSection>(
    "SELECT id, key, title, position, body, sources, status, updated_at FROM demand_sections WHERE demand_id = $1 ORDER BY position",
    [d.rows[0].id],
  );
  return { demand: d.rows[0], sections: sections.rows };
}

function matterSummary(m: Matter, demandAmount: string | null): string {
  return [
    `Case: ${m.title}`,
    `Client: ${m.client_name}`,
    m.incident && `Incident: ${m.incident}`,
    m.incident_date && `Date of loss: ${m.incident_date}`,
    m.state && `State: ${m.state}`,
    m.insurer && `Insurance company: ${m.insurer}`,
    m.claim_number && `Claim number: ${m.claim_number}`,
    m.policy_limit && `Policy limit: $${money(Number(m.policy_limit))}`,
    demandAmount && `Settlement demand amount: $${money(Number(demandAmount))}`,
  ]
    .filter(Boolean)
    .join("\n");
}

const MAX_FACTS_IN_PROMPT = 400;

/** Draft (or redraft) one section with the AI. */
export async function draftDemandSection(
  orgId: string,
  userId: string,
  sectionId: string,
  tone: DemandTone,
  instruction: string,
) {
  if (!isUuid(sectionId)) return null;
  const ctx = await withOrg(orgId, async (db) => {
    const s = await db.query<{ id: string; key: string; title: string; body: string; matter_id: string; amount: string | null }>(
      `SELECT s.id, s.key, s.title, s.body, d.matter_id, d.amount::text
         FROM demand_sections s JOIN demands d ON d.id = s.demand_id WHERE s.id = $1`,
      [sectionId],
    );
    if (!s.rows.length) return null;
    const matter = await getMatter(db, s.rows[0].matter_id);
    if (!matter) return null;
    return { section: s.rows[0], matter, facts: await listFacts(db, matter.id) };
  });
  if (!ctx) return null;

  const def = DEMAND_SECTIONS.find((d) => d.key === ctx.section.key);
  const facts = ctx.facts.slice(0, MAX_FACTS_IN_PROMPT);
  const body = await draftSection({
    sectionTitle: ctx.section.title,
    guidance: def?.guidance ?? "",
    matter: matterSummary(ctx.matter, ctx.section.amount),
    facts: facts.map((f, i) => ({
      n: i + 1,
      date: f.event_date,
      kind: f.kind,
      provider: f.provider,
      summary: f.summary,
      amount: f.amount === null ? null : Number(f.amount),
      quote: f.quote,
    })),
    specialsTotal: specialsTotal(ctx.facts),
    tone,
    instruction,
    current: instruction ? stripCites(ctx.section.body) : "",
  });

  // Keep only the facts the draft cites, renumbered 1..n in order of first use.
  const { text, sources } = renumber(body, facts.map((f) => f.id));
  await withOrg(orgId, async (db) => {
    await db.query(
      "UPDATE demand_sections SET body = $2, sources = $3, status = 'draft', updated_at = now() WHERE id = $1",
      [sectionId, text, JSON.stringify(sources)],
    );
    await db.query("UPDATE demands SET updated_at = now() WHERE id = (SELECT demand_id FROM demand_sections WHERE id = $1)", [sectionId]);
    await db.query("UPDATE matters SET status = 'drafting' WHERE id = $1 AND status IN ('intake', 'records')", [ctx.matter.id]);
    await audit(db, orgId, userId, "demand.drafted", ctx.matter.title, { matterId: ctx.matter.id, section: ctx.section.key, tone });
  });
  return { body: text, sources };
}

function stripCites(s: string): string {
  return s.replace(/\[\d+\]/g, "");
}

/** Turn [n] markers that point at the full fact list into [1], [2]... with a short source list. */
export function renumber(body: string, factIds: string[]): { text: string; sources: string[] } {
  const sources: string[] = [];
  const text = body.replace(/\[(\d+)\]/g, (whole, n) => {
    const id = factIds[Number(n) - 1];
    if (!id) return "";
    let idx = sources.indexOf(id);
    if (idx === -1) idx = sources.push(id) - 1;
    return `[${idx + 1}]`;
  });
  return { text, sources };
}

// ---------------------------------------------------------------------------
// Word export
// ---------------------------------------------------------------------------

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function inlineHtml(s: string): string {
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
    .replace(/(^|[^*])\*(?!\s)(.+?)\*/g, "$1<i>$2</i>")
    .replace(/\[(\d+)\]/g, "<sup>[$1]</sup>");
}

/** Light Markdown to HTML for the Word file: paragraphs, lists, and tables. */
function blocksHtml(md: string): string {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim() || /^_demo mode/i.test(line.trim())) {
      i++;
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(line)) {
      const rows: string[][] = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
        if (!/^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i])) rows.push(lines[i].trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim()));
        i++;
      }
      out.push(
        `<table border="1" cellpadding="6" style="border-collapse:collapse">${rows
          .map((r, ri) => `<tr>${r.map((c) => (ri === 0 ? `<th>${inlineHtml(c)}</th>` : `<td>${inlineHtml(c)}</td>`)).join("")}</tr>`)
          .join("")}</table>`,
      );
      continue;
    }
    if (/^\s*[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*[-*•]\s+/, ""));
      out.push(`<ul>${items.map((t) => `<li>${inlineHtml(t)}</li>`).join("")}</ul>`);
      continue;
    }
    const h = /^#{1,6}\s+(.*)$/.exec(line);
    if (h) {
      out.push(`<h3>${inlineHtml(h[1])}</h3>`);
      i++;
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^\s*([-*•]\s|\||#)/.test(lines[i])) para.push(lines[i++]);
    if (para.length) out.push(`<p>${inlineHtml(para.join(" "))}</p>`);
    else i++;
  }
  return out.join("\n");
}

/** A Word-readable HTML file with the letter and an exhibit list of every citation. */
export function demandDocHtml(matter: Matter, sections: DemandSection[], facts: Fact[], firmName: string): string {
  const byId = new Map(facts.map((f) => [f.id, f]));
  let sectionNo = 0;
  const parts = sections
    .filter((s) => s.body.trim())
    .map((s) => {
      const cites = s.sources
        .map((id, i) => {
          const f = byId.get(id);
          return f ? `<li value="${i + 1}">${esc(f.filename)}, page ${f.page_no ?? "?"}: “${esc(f.quote.slice(0, 300))}”</li>` : "";
        })
        .join("");
      sectionNo++;
      return `<h2>${sectionNo}. ${esc(s.title)}</h2>\n${blocksHtml(s.body)}${cites ? `<p style="font-size:9pt;color:#555">Sources for this section:</p><ol style="font-size:9pt;color:#555">${cites}</ol>` : ""}`;
    });
  const re = [matter.insurer && `Insurer: ${matter.insurer}`, matter.claim_number && `Claim no. ${matter.claim_number}`, `Our client: ${matter.client_name}`, matter.incident_date && `Date of loss: ${matter.incident_date}`]
    .filter(Boolean)
    .map((l) => esc(l as string))
    .join("<br>");
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${esc(matter.title)} demand</title>
<style>body{font-family:'Times New Roman',serif;font-size:12pt;line-height:1.5}h1{font-size:16pt}h2{font-size:13pt;margin-top:18pt}th{background:#eee}</style></head>
<body><p>${esc(firmName)}</p><p>${new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</p>
<p><b>Re:</b><br>${re}</p><h1>Settlement demand: ${esc(matter.title)}</h1>
${parts.join("\n")}
</body></html>`;
}

// ---------------------------------------------------------------------------
// Case file extras: recent activity and demand progress
// ---------------------------------------------------------------------------

export type Activity = { action: string; target: string; detail: Record<string, unknown>; user_name: string | null; created_at: Date };

/** Recent audit events for this matter, including uploads to its Vault. */
export async function matterActivity(db: Db, matter: Matter, limit = 6): Promise<Activity[]> {
  const r = await db.query<Activity>(
    `SELECT a.action, a.target, a.detail, u.name AS user_name, a.created_at
       FROM audit_events a LEFT JOIN users u ON u.id = a.user_id
      WHERE a.detail->>'matterId' = $1 OR (a.action = 'document.uploaded' AND a.detail->>'vaultId' = $2)
      ORDER BY a.created_at DESC LIMIT $3`,
    [matter.id, matter.vault_id, limit],
  );
  return r.rows;
}

export async function demandProgress(db: Db, matterId: string) {
  const r = await db.query<{ total: number; drafted: number; approved: number; exported: boolean }>(
    `SELECT count(s.id)::int AS total,
            count(s.id) FILTER (WHERE s.status <> 'empty')::int AS drafted,
            count(s.id) FILTER (WHERE s.status = 'approved')::int AS approved,
            EXISTS (SELECT 1 FROM audit_events a WHERE a.action = 'demand.exported' AND a.detail->>'matterId' = $1) AS exported
       FROM demands d LEFT JOIN demand_sections s ON s.demand_id = d.id
      WHERE d.matter_id = $1::uuid`,
    [matterId],
  );
  return r.rows[0] ?? { total: 0, drafted: 0, approved: 0, exported: false };
}
