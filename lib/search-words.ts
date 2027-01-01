// The words of a question, ready for Postgres full-text search. Works for accents and every alphabet.

const MAX_WORDS = 30;

// A word of two or more letters or digits in any alphabet, with its accents. Accepts: "notice", "30", "résiliation", "договор". Rejects: one letter, as in "a".
// https://regex101.com/?regex=%5B%5Cp%7BL%7D%5Cp%7BN%7D%5D%5B%5Cp%7BL%7D%5Cp%7BM%7D%5Cp%7BN%7D%5D%2B&flags=gu&testString=a%20notice%20of%2030%20jours%20de%20r%C3%A9siliation
const WORD = /[\p{L}\p{N}][\p{L}\p{M}\p{N}]+/gu;

// Writing that puts no spaces between words, or joins endings to them. Accepts: "解除", "解約", "계약을". Rejects: "notice", "договор".
// https://regex101.com/?regex=%5B%5Cp%7BScript%3DHan%7D%5Cp%7BScript%3DHiragana%7D%5Cp%7BScript%3DKatakana%7D%5Cp%7BScript%3DHangul%7D%5Cp%7BScript%3DThai%7D%5Cp%7BScript%3DLao%7D%5Cp%7BScript%3DKhmer%7D%5Cp%7BScript%3DMyanmar%7D%5D%2B&flags=gu&testString=%E5%90%88%E5%90%8C%E8%A7%A3%E9%99%A4%20notice
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]+/gu;

export type SearchWords = {
  /** For to_tsquery: every word, joined with "or". Empty when there are none. */
  query: string;
  /** Pairs of letters to look for inside the text, for writing without spaces, where Postgres cannot tell words apart. */
  pairs: string[];
};

/** Each two letters in a row. One letter on its own stays as it is. */
function pairsOf(run: string): string[] {
  const all = Array.from(run);
  return all.length === 1 ? all : all.slice(1).map((c, i) => all[i] + c);
}

const unique = (list: string[]) => Array.from(new Set(list)).slice(0, MAX_WORDS);

export function searchWords(question: string): SearchWords {
  const text = question.normalize("NFC").toLowerCase();
  return {
    query: unique(text.replace(UNSPACED, " ").match(WORD) ?? []).map((w) => `'${w}'`).join(" | "),
    pairs: unique((text.match(UNSPACED) ?? []).flatMap(pairsOf)),
  };
}

/**
 * SQL that matches a chunk and ranks it. `query` and `pairs` are the placeholders for the two parts.
 * The pairs are only looked for when there are some, because that reads every passage.
 */
export function matchSql(words: SearchWords, query: string, pairs: string): { where: string; rank: string } {
  const word = `c.tsv @@ to_tsquery('english', ${query})`;
  const rank = `ts_rank_cd(c.tsv, to_tsquery('english', ${query}))`;
  const found = `(SELECT count(*) FROM unnest(${pairs}::text[]) AS p(t) WHERE strpos(lower(c.text), p.t) > 0)`;
  if (!words.pairs.length) return { where: `(${word} AND ${pairs}::text[] IS NOT NULL)`, rank };
  return { where: `(${word} OR ${found} > 0)`, rank: `(${found} + ${rank})` };
}
