import type { Db } from "./db";

// How one person likes their chat answers: how long, how laid out, and one note in their own words.

export type AnswerStyle = { length: "" | "short" | "detailed"; layout: "" | "bullets" | "prose"; note: string };

export const STYLE_NOTE_MAX = 300;
export const NO_STYLE: AnswerStyle = { length: "", layout: "", note: "" };

const LENGTH_RULES = {
  "": "",
  short: "Keep answers short: give the answer first, then only what is needed to act on it.",
  detailed: "Give full answers: explain the reasoning, and cover exceptions and open points.",
};
const LAYOUT_RULES = {
  "": "",
  bullets: "Lay answers out as short bullet points where you can.",
  prose: "Write answers in plain paragraphs. Use bullet points only for a real list.",
};

const pick = <T extends string>(rules: Record<T, string>, v: unknown): T => (typeof v === "string" && Object.hasOwn(rules, v) ? v : "") as T;

/** Read a style from a request body. Unknown values count as "no preference". */
export function styleInput(body: Record<string, unknown>): AnswerStyle {
  return {
    length: pick(LENGTH_RULES, body.length),
    layout: pick(LAYOUT_RULES, body.layout),
    note: typeof body.note === "string" ? body.note.trim().split("\n").join(" ").slice(0, STYLE_NOTE_MAX) : "",
  };
}

/** The rule added to chat prompts. Empty when the person has no preference. */
export function styleNote(s: AnswerStyle): string {
  const lines = [LENGTH_RULES[s.length], LAYOUT_RULES[s.layout], s.note].filter(Boolean).map((l) => `- ${l}`);
  return lines.length ? `How this lawyer likes answers in chat (a drafted document keeps its usual form, and the request itself comes first):\n${lines.join("\n")}` : "";
}

export async function getStyle(db: Db, userId: string): Promise<AnswerStyle> {
  const r = await db.query<AnswerStyle>("SELECT answer_length AS length, answer_layout AS layout, answer_note AS note FROM memory_settings WHERE user_id = $1", [userId]);
  return r.rows[0] ?? NO_STYLE;
}

export async function saveStyle(db: Db, orgId: string, userId: string, s: AnswerStyle): Promise<void> {
  await db.query(
    `INSERT INTO memory_settings (org_id, user_id, answer_length, answer_layout, answer_note) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (org_id, user_id) DO UPDATE SET answer_length = $3, answer_layout = $4, answer_note = $5`,
    [orgId, userId, s.length, s.layout, s.note],
  );
}
