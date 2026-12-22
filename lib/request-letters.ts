import { waiting, type RequestItem } from "./request-items";
import { moveDay } from "./typed-day";

// The wording of a records request: the firm's letter with a signed authorization, the client's own
// request for their records, and a second letter when the first gets no answer. Fixed text, so it
// works without AI and always says the same thing. A person reads it, can change it, and sends it.

export const LETTER_KINDS = ["firm", "patient"] as const;
export type LetterKind = (typeof LETTER_KINDS)[number];
export type LetterFields = {
  kind: LetterKind;
  provider: string;
  address: string;
  patient: string;
  /** Dates are YYYY-MM-DD. */
  born_on: string | null;
  care_from: string | null;
  /** null means up to now. */
  care_to: string | null;
  /** Who the letter is from, and where the records should go. */
  reply_to: string;
  signer: string;
  items: RequestItem[];
};
export type LetterHead = { from: string[]; date: string; to: string[]; about: [string, string][] };

/**
 * A patient's request for their own records has to be answered within 30 days. From July 19, 2027 that
 * becomes 15 calendar days. Either way the provider can take one more stretch of up to 30 days, if it
 * writes with the reason and a date before the first limit ends. 45 CFR 164.524(b)(2), as changed by
 * 91 FR 74848: https://www.govinfo.gov/content/pkg/FR-2026-11-19/html/2026-23429.htm
 */
export const NEW_LIMIT_FROM = "2027-07-19";
const OLD_LIMIT = 30;
const NEW_LIMIT = 15;
/** HIPAA sets no time limit for a request made with a signed authorization, so this one is only a polite default. */
const FIRM_DAYS = 30;
/** How long the second letter gives. */
export const SECOND_DAYS = 14;

/** How many days a first letter gives, for a letter sent on this day. */
export function answerDays(kind: LetterKind, sentOn: string): number {
  if (kind === "firm") return FIRM_DAYS;
  return sentOn >= NEW_LIMIT_FROM ? NEW_LIMIT : OLD_LIMIT;
}
export const dueFor = (kind: LetterKind, sentOn: string): string => moveDay(sentOn, { days: answerDays(kind, sentOn) });

const LONG: Intl.DateTimeFormatOptions = { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" };
export const longDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", LONG);
const lines = (text: string) =>
  text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

function careDates(f: LetterFields): string {
  if (f.care_from) return `${longDate(f.care_from)} to ${f.care_to ? longDate(f.care_to) : "the present"}`;
  return f.care_to ? `Up to ${longDate(f.care_to)}` : "";
}

/** Everything above the greeting. It always comes from the details, so it can't disagree with them. */
export function letterHead(f: LetterFields, date: string, second = false): LetterHead {
  const from = lines(f.reply_to);
  const address = lines(f.address);
  const about: [string, string][] = [
    ["Re", `${second ? "Second request" : "Request"} for medical records and bills`],
    ["Patient", f.patient],
    ["Date of birth", f.born_on ? longDate(f.born_on) : "[ADD: date of birth]"],
    ["Dates of care", careDates(f)],
  ];
  return {
    from: from.length ? from : [f.kind === "firm" ? "[ADD: your firm's name and address]" : "[ADD: your client's name and address]"],
    date: longDate(date),
    to: [f.provider, ...(address.length ? address : ["[ADD: the provider's address]"])],
    about: about.filter(([, value]) => value),
  };
}

/** A numbered list of what has not come yet. */
const stillNeeded = (items: RequestItem[]) =>
  items
    .filter(waiting)
    .map((item, i) => `${i + 1}. ${item.left || item.ask}.`)
    .join("\n");
const SIGNATURE = "Signature: ______________________________";
const GREETING = "To the medical records team:";
const NO_RECORD = "If you don't have one of these records, please send a short note that says so. The name of anyone who might have it would help too.";
const RIGHT_OF_ACCESS = "under the HIPAA right of access (45 CFR 164.524)";
const join = (parts: string[]) => parts.filter(Boolean).join("\n\n");

/** The first letter, from the greeting down. "date" picks the time limit in force that day. */
export function letterBody(f: LetterFields, date: string): string {
  const list = stillNeeded(f.items);
  const days = answerDays(f.kind, date);
  if (f.kind === "firm")
    return join([
      GREETING,
      `We represent ${f.patient} in a personal injury claim, and we're gathering the records of the care you gave. ${f.patient}'s signed HIPAA authorization is enclosed. Please send us a copy of the following:`,
      list,
      "Electronic copies, such as PDF files, work best for us. Please send them to the address at the top of this letter.",
      "If there's a charge, please send us the invoice before you make the copies.",
      NO_RECORD,
      `We'd be grateful for a reply within ${days} days of the date of this letter.`,
      "Thank you for your help,",
      SIGNATURE,
      f.signer,
      "Enclosed: signed HIPAA authorization",
    ]);
  return join([
    GREETING,
    `I'm asking for a copy of my own health records, ${RIGHT_OF_ACCESS}. Please send me the following:`,
    list,
    "An electronic copy, such as a PDF file, is best for me. Please send it to the address at the top of this letter.",
    `HIPAA gives you up to ${days} ${days === NEW_LIMIT ? "calendar days" : "days"} to act on this request. If you need longer, please write to me within that time with the reason and the date I can expect the copies.`,
    "A fee for my own copy can cover only copying, supplies and postage. Please tell me the amount before you make the copies.",
    "If you can't send part of this, please tell me in writing which part and why.",
    "Thank you for your help,",
    SIGNATURE,
    f.signer,
  ]);
}

/** The second letter. It asks only for what has not come yet. */
export function secondBody(f: LetterFields, firstSentOn: string): string {
  const some = f.items.some((i) => i.state === "in" || i.state === "part");
  const [we, us] = f.kind === "firm" ? ["we", "us"] : ["I", "me"];
  const asked = f.kind === "firm" ? `we wrote to ask you for records of ${f.patient}'s care` : `I asked you for a copy of my own health records, ${RIGHT_OF_ACCESS}`;
  return join([
    GREETING,
    `On ${longDate(firstSentOn)}, ${asked}. ${some ? "Thank you for what you've sent so far." : ""} This is what ${we} still need:`.replaceAll("  ", " "),
    stillNeeded(f.items),
    `Please send ${us} these within ${SECOND_DAYS} days of the date of this letter, or let ${us} know when to expect them.`,
    NO_RECORD,
    "If they're already on the way, thank you, and please set this letter aside.",
    "Thank you for your help,",
    SIGNATURE,
    f.signer,
    f.kind === "firm" ? "Enclosed: a copy of our first letter and the signed HIPAA authorization" : "Enclosed: a copy of my first letter",
  ]);
}

type Written = LetterFields & { letter: string | null; second: string | null; sent_on: string | null; second_sent_on: string | null };
/** One of a request's two letters, whole. Until it is sent it is dated today. */
export function letterParts(r: Written, second: boolean, today: string): { head: LetterHead; body: string } {
  const date = (second ? r.second_sent_on : r.sent_on) ?? today;
  return { head: letterHead(r, date, second), body: second ? (r.second ?? secondBody(r, r.sent_on ?? today)) : (r.letter ?? letterBody(r, date)) };
}

/** The same letter as plain text, for the export and for copying. */
export function letterFor(r: Written, second: boolean, today: string): string {
  const { head, body } = letterParts(r, second, today);
  return [head.from.join("\n"), head.date, head.to.join("\n"), head.about.map(([label, value]) => `${label}: ${value}`).join("\n"), body].join("\n\n");
}
