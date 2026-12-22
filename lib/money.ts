// Dollar amounts, for pages and letters. No server code, so the browser can use it too.

const WHOLE = 0;
const WITH_CENTS = 2;

/** "$1,250" for whole dollars, "$1,250.50" when there are cents. */
export function dollarsAndCents(n: number): string {
  const digits = Number.isInteger(n) ? WHOLE : WITH_CENTS;
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: digits, maximumFractionDigits: digits });
}
