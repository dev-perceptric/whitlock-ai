import "server-only";
import { Paragraph, TextRun } from "docx";
import { audit } from "./audit";
import type { Db } from "./db";
import { printable } from "./demand-docx";
import { pagesToDocx, safeFilename } from "./docx";
import { BAD_REQUEST, HttpError } from "./errors";
import { getMatter, type MatterRow } from "./matters";
import { currentRequest, requireRequest } from "./record-requests";
import { letterParts, type LetterHead } from "./request-letters";
import { sentToday } from "./typed-day";

// A records request as a Word file, ready to print or fax. The wording is plain text, so it goes in
// line by line, the way it reads on screen.

const BLOCK_AFTER = 200;

/** A group of lines with space after the last one. */
const block = (lines: string[]) => lines.map((text, i) => new Paragraph({ spacing: { after: i === lines.length - 1 ? BLOCK_AFTER : 0 }, children: [new TextRun(printable(text))] }));

function headBlocks(head: LetterHead): Paragraph[] {
  const about = head.about.map(
    ([label, value], i) => new Paragraph({ spacing: { after: i === head.about.length - 1 ? BLOCK_AFTER : 0 }, children: [new TextRun({ text: `${label}: `, bold: true }), new TextRun(printable(value))] }),
  );
  return [...block(head.from), ...block([head.date]), ...block(head.to), ...about];
}

/** The letter for a person who can see the case. "second" gives the second letter, and "today" is the date where they are. */
export async function exportRequest(db: Db, orgId: string, userId: string, id: string, second: boolean, today = sentToday(null)): Promise<{ file: Buffer; filename: string }> {
  const r = await currentRequest(db, await requireRequest(db, userId, id, "see"));
  if (second && !r.sent_on) throw new HttpError(BAD_REQUEST, "Send the first letter before you write a second one.");
  const matter = (await getMatter(db, r.matter_id)) as MatterRow;
  const { head, body } = letterParts(r, second, today);
  const name = `${second ? "Second records request" : "Records request"} - ${r.provider} - ${matter.name}`;
  const file = await pagesToDocx([...headBlocks(head), ...body.split("\n\n").flatMap((part) => block(part.split("\n")))], name);
  await audit(db, orgId, userId, "request.exported", r.provider, { matterId: r.matter_id, requestId: r.id, second });
  return { file, filename: safeFilename(name, ".docx") };
}
