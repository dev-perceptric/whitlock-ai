import "server-only";
import { Paragraph, TextRun } from "docx";
import { audit } from "./audit";
import type { Db } from "./db";
import { CITE_RE, type DemandSection, type DemandSource } from "./demand-check";
import { openDemand } from "./demand";
import { markdownBlocks, pagesToDocx, safeFilename } from "./docx";
import { BAD_REQUEST, HttpError } from "./errors";
import { showDate } from "./facts";
import { requireInjuryCase, type InjuryCase } from "./injury";
import { getMatter, type MatterRow } from "./matters";

// The demand letter as a Word file: the firm, the date, what it is about, the sections, and one
// list of sources. A plain copy leaves the citation marks and the list out.

const SPACE_AFTER = 160;
const SMALL_HALF_POINTS = 20; // 10 pt
const LONG_DATE: Intl.DateTimeFormatOptions = { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" };
// Control characters that Word refuses to open. Matches "\u0001" from a bad scan; rejects tabs and new lines.
// https://regex101.com/?flavor=javascript&regex=%5B%5Cu0000-%5Cu0008%5Cu000b%5Cu000c%5Cu000e-%5Cu001f%5D&flags=g&testString=a%01b
const CONTROL_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g;
// A citation mark with the space before it. Matches " [2]" in "term [2]."; rejects "[CONFIRM: wages]".
// https://regex101.com/?flavor=javascript&regex=%5Cs%3F%5C%5B%5Cd%2B%5C%5D&flags=g&testString=term%20%5B2%5D.%20%5BCONFIRM%3A%20wages%5D
const SPACED_CITE_RE = /\s?\[\d+\]/g;

export const printable = (s: string) => s.replace(CONTROL_RE, "");
const sourceKey = (s: DemandSource) => [s.documentId, s.version, s.page, s.quote].join("\n");

/** Give each source one number for the whole letter, in order of first use. */
function numberSources(sections: DemandSection[]): { bodies: string[]; sources: DemandSource[] } {
  const numbers = new Map<string, number>();
  const sources: DemandSource[] = [];
  const bodies = sections.map((s) =>
    s.body.replace(CITE_RE, (_, n: string) => {
      const source = s.sources[Number(n) - 1];
      if (!source) return "";
      const key = sourceKey(source);
      if (!numbers.has(key)) numbers.set(key, sources.push(source));
      return `[${numbers.get(key)}]`;
    }),
  );
  return { bodies, sources };
}

const line = (text: string, more: { bold?: boolean; size?: number } = {}) => new Paragraph({ spacing: { after: SPACE_AFTER }, children: [new TextRun({ text: printable(text), ...more })] });

export type LetterInput = { firm: string; matter: string; client: string; injury: InjuryCase; sections: DemandSection[]; citations: boolean; date: Date };

/** Build the Word letter. Sections with no text are left out. */
export async function demandToDocx(o: LetterInput): Promise<Buffer> {
  const written = o.sections.filter((s) => s.body.trim());
  const { bodies, sources } = numberSources(written);
  const re: [string, string][] = [
    ["Insurance company", o.injury.insurer],
    ["Claim number", o.injury.claim_number],
    ["Our client", o.client],
    ["Date of loss", o.injury.incident_date ? showDate({ happened_on: o.injury.incident_date, date_text: "" }) : ""],
  ];
  const about = re.filter(([, v]) => v).map(([k, v]) => new Paragraph({ children: [new TextRun({ text: `${k}: `, bold: true }), new TextRun({ text: printable(v) })] }));
  const body = written.flatMap((s, i) => [
    ...markdownBlocks(`## ${i + 1}. ${s.title}`, false),
    ...markdownBlocks(printable(o.citations ? bodies[i] : s.body.replace(SPACED_CITE_RE, "")), o.citations, new Set(sources.map((_, n) => n + 1))),
  ]);
  const list = sources.map((s, i) => line(`${i + 1}. ${s.filename}${s.page ? `, page ${s.page}` : ""}: “${s.quote}”`, { size: SMALL_HALF_POINTS }));
  return pagesToDocx(
    [line(o.firm, { bold: true }), line(o.date.toLocaleDateString("en-US", LONG_DATE)), ...about, line(""), ...body, ...(o.citations && list.length ? [...markdownBlocks("## Sources", false), ...list] : [])],
    `Demand letter: ${o.matter}`,
  );
}

/** The letter for a person who can see the case. "today" is the date where they are. */
export async function exportDemand(db: Db, o: { orgId: string; userId: string; firm: string; matterId: string; citations: boolean; today: string }): Promise<{ file: Buffer; filename: string }> {
  const injury = await requireInjuryCase(db, o.userId, o.matterId, "see");
  const { sections } = await openDemand(db, o.orgId, o.userId, o.matterId);
  if (!sections.some((s) => s.body.trim())) throw new HttpError(BAD_REQUEST, "Write at least one section before you download the letter.");
  const matter = (await getMatter(db, o.matterId)) as MatterRow;
  const file = await demandToDocx({ firm: o.firm, matter: matter.name, client: matter.client, injury, sections, citations: o.citations, date: new Date(`${o.today}T00:00:00Z`) });
  await audit(db, o.orgId, o.userId, "demand.exported", matter.name, { matterId: matter.id, citations: o.citations });
  return { file, filename: safeFilename(`Demand letter${o.citations ? " with citations" : ""} - ${matter.name}`, ".docx") };
}
