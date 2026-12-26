// The other companies' products our articles describe. A price is written once, in content/tools.json, and every article shows it.
import TOOLS from "@/content/tools.json";
import { PLANS, TRIAL_DAYS, type PlanId } from "./plans";

export type Tool = {
  name: string;
  /** Every public plan, one line each. */
  price: string[];
  /** The price and the trial in a few words, for a table. */
  priceShort: string;
  trialShort: string;
  /** The maker's own pages behind the facts. */
  sources: { label: string; url: string }[];
  /** True when public/blog/<slug>.webp is a picture of its website. */
  picture: boolean;
  /** The month its pages were read, as in December 2026. */
  checked: string;
};

const each = "per person each month";
const seat = (plan: PlanId) => `$${PLANS[plan].pricePerSeat}`;

// Our own prices come from the plans, so an article can't fall behind the pricing page.
const WHITLOCK: Tool = {
  name: "Whitlock",
  price: [`Starter: ${seat("starter")} ${each}`, `Team: ${seat("team")} ${each}`, `Firm: ${seat("firm")} ${each}`],
  priceShort: `${seat("starter")} to ${seat("firm")} ${each}`,
  trialShort: `${TRIAL_DAYS} days, no card`,
  sources: [],
  picture: false,
  checked: "",
};

const ALL: Record<string, Tool> = { ...TOOLS, whitlock: WHITLOCK };

export function toolOf(slug: string): Tool {
  const tool = ALL[slug];
  if (!tool) throw new Error(`No tool called "${slug}" in content/tools.json`);
  return tool;
}

const list = (lines: string[]) => lines.map((l) => `- ${l}`).join("\n");
const links = (t: Tool) => {
  const all = t.sources.map((s) => `[${s.label}](${s.url})`);
  return `${t.name}: ${all.length > 1 ? `${all.slice(0, -1).join(", ")} and ${all.at(-1)}` : all[0]}`;
};

// Finds [price harvey], [picture harvey], {harvey.price} and {harvey.trial}.
// https://regex101.com/?regex=%5C%5B(price%7Cpicture)%20(%5B%5Cw-%5D%2B)%5C%5D%7C%5C%7B(%5B%5Cw-%5D%2B)%5C.(price%7Ctrial)%5C%7D&flags=g&testString=%5Bprice%20harvey%5D
const MARK = /\[(price|picture) ([\w-]+)\]|\{([\w-]+)\.(price|trial)\}/g;

/** Puts each tool's price, trial, picture and sources where an article's text asks for them. */
export function fillTools(text: string): string {
  const named = [...new Set([...text.matchAll(MARK)].map((m) => m[2] ?? m[3]))].map(toolOf).filter((t) => t.sources.length);
  return text
    .replace(MARK, (_, block, a, b, word) => {
      const slug = a ?? b;
      const tool = toolOf(slug);
      if (block === "price") return `**Pricing**\n\n${list(tool.price)}`;
      if (block === "picture") return tool.picture ? `![${tool.name} website, ${tool.checked}](/blog/${slug}.webp)` : "";
      return word === "trial" ? tool.trialShort : tool.priceShort;
    })
    .replace("[sources]", list(named.map(links)));
}
