// What AI use costs at the provider's list price. An estimate for the AI use page; nobody is billed from it.

export type Tokens = { input: number; output: number; cacheRead: number; cacheWrite: number };
/** US dollars per million tokens. */
export type Prices = Tokens;

const MILLION = 1_000_000;
const CENT = 0.01;
/** List prices for the default model (Anthropic's pricing page, December 2026). */
const DEFAULT_PRICES: Prices = { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 };
/** Without their own setting, reused and saved input follow the input price at these shares. */
const CACHE_READ_SHARE = 0.1;
const CACHE_WRITE_SHARE = 1.25;

const price = (v: string | undefined): number | null => (v?.trim() && Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : null);

/**
 * Prices from the server's settings, or the built-in ones when the default model is in use.
 * null when another model is set without its prices, so the page shows tokens only.
 */
export function pricesFrom(env: Record<string, string | undefined>, onDefaultModel: boolean): Prices | null {
  const input = price(env.AI_PRICE_INPUT);
  const output = price(env.AI_PRICE_OUTPUT);
  if (input === null || output === null) return onDefaultModel ? DEFAULT_PRICES : null;
  return {
    input,
    output,
    cacheRead: price(env.AI_PRICE_CACHE_READ) ?? input * CACHE_READ_SHARE,
    cacheWrite: price(env.AI_PRICE_CACHE_WRITE) ?? input * CACHE_WRITE_SHARE,
  };
}

/** US dollars for these tokens. */
export function costOf(t: Tokens, p: Prices): number {
  return (t.input * p.input + t.output * p.output + t.cacheRead * p.cacheRead + t.cacheWrite * p.cacheWrite) / MILLION;
}

/** "$12.30". Anything above zero but below a cent says so. */
export function money(dollars: number): string {
  if (dollars > 0 && dollars < CENT) return "under $0.01";
  return dollars.toLocaleString("en-US", { style: "currency", currency: "USD" });
}
