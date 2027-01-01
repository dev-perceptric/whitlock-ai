// Tells a citation mark such as [2] from a number in square brackets that belongs to the text,
// such as "within [30] days" or "$[500]". Plain functions, safe in the browser too.

// Bold, italic and opening brackets around a mark. Matches the " **" in "within **"; nothing in "within".
// https://regex101.com/?regex=%5B%5Cs*_%28%5D%2B%24&testString=within%20**
const WRAP_BEFORE = /[\s*_(]+$/;
// The same after a mark. Matches the "**" in "** days"; nothing in " days".
// https://regex101.com/?regex=%5E%5B*_%29%5D%2B&testString=**%20days
const WRAP_AFTER = /^[*_)]+/;
// Money before a blank amount. Matches "$" and "USD"; rejects "paid".
// https://regex101.com/?regex=%28%3F%3A%5B%24%E2%82%AC%C2%A3%C2%A5%5D%7C%5Cb%28%3F%3AUSD%7CEUR%7CGBP%7CCAD%7CAUD%7CCHF%29%29%24&testString=cap%20of%20%24
const MONEY = /(?:[$€£¥]|\b(?:USD|EUR|GBP|CAD|AUD|CHF))$/;
// Words that need a number after them. Matches "within", "at least" and "Section"; rejects "rent".
// https://regex101.com/?regex=%28%3F%3A%C2%A7%7C%5Cb%28%3F%3Awithin%7Cleast%7Cmost%7Cthan%7Cexceed%28%3F%3As%7Cing%29%3F%7Ca%7Can%7Cthe%7Cevery%7Ceach%7Cnext%7Cadditional%7Capproximately%7Cat%7Cparas%3F%7Cparagraphs%3F%7Csections%3F%7Carticles%3F%7Cclauses%3F%7Cexhibits%3F%7Cschedules%3F%29%29%24&flags=i&testString=at%20least
const NEEDS_NUMBER =
  /(?:§|\b(?:within|least|most|than|exceed(?:s|ing)?|a|an|the|every|each|next|additional|approximately|at|paras?|paragraphs?|sections?|articles?|clauses?|exhibits?|schedules?))$/i;
// The rest of an amount. Matches "%", ",000", ".5" and " million"; rejects ", and" and ".".
// https://regex101.com/?regex=%5E%28%3F%3A%5Cs%3F%25%7C%2C%5Cd%7B3%7D%7C%5C.%5Cd%7C%5Cs%28%3F%3Ahundred%7Cthousand%7Cmillion%7Cbillion%29%5Cb%29&flags=i&testString=%2C000
const AMOUNT_GOES_ON = /^(?:\s?%|,\d{3}|\.\d|\s(?:hundred|thousand|million|billion)\b)/i;
// What is counted, also after a range. Matches " days", " business days", "-day" and " to [10] days"; rejects " and".
// https://regex101.com/?regex=%5E%28%3F%3A%5Cs*%28%3F%3A-%7C%E2%80%93%7Cto%7Cor%29%5Cs*%5C%5B%5Cd%2B%5C%5D%29%3F%5B%5Cs-%5D%28%3F%3A%28%3F%3Abusiness%7Ccalendar%7Cconsecutive%7Cworking%29%5Cs%29%3F%28%3F%3Aminute%7Chour%7Cday%7Cweek%7Cmonth%7Cyear%7Cquarter%7Cpercent%7Cdollar%7Ceuro%7Ccent%7Cshare%7Cunit%7Cmile%7Cacre%7Ccop%28%3F%3Ay%7Cies%29%7Cinstallment%7Csquare%29s%3F%5Cb&flags=i&testString=%20to%20%5B10%5D%20days
const COUNTED =
  /^(?:\s*(?:-|–|to|or)\s*\[\d+\])?[\s-](?:(?:business|calendar|consecutive|working)\s)?(?:minute|hour|day|week|month|year|quarter|percent|dollar|euro|cent|share|unit|mile|acre|cop(?:y|ies)|installment|square)s?\b/i;

/**
 * Whether the "[n]" that starts at `index` is a citation. It must be a number in `known`, the source
 * numbers of this message, and must not read as a blank or an amount. When unsure, the answer is no,
 * so the writer's own text stays as it is.
 */
export function isCiteMark(text: string, index: number, n: number, known: ReadonlySet<number>): boolean {
  if (!known.has(n)) return false;
  const before = text.slice(0, index).replace(WRAP_BEFORE, "");
  const after = text.slice(text.indexOf("]", index) + 1).replace(WRAP_AFTER, "");
  return !MONEY.test(before) && !NEEDS_NUMBER.test(before) && !AMOUNT_GOES_ON.test(after) && !COUNTED.test(after);
}
