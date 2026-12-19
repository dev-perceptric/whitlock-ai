// Outside sources a thread can search besides its Vault. Safe to import in the browser.

export const OUTSIDE = ["web", "edgar", "caselaw", "eulaw", "statutes"] as const;
export type OutsideKey = (typeof OUTSIDE)[number];
export type OutsideSources = Record<OutsideKey, boolean>;

export const OUTSIDE_NAMES: Record<OutsideKey, { menu: string; chip: string; setting: string; about: string }> = {
  web: { menu: "Web search", chip: "Web", setting: "Web search", about: "Threads can search the public web and cite the pages they use." },
  edgar: {
    menu: "SEC filings (EDGAR)",
    chip: "SEC filings",
    setting: "SEC filings (EDGAR)",
    about: "Threads can search and read public company filings from the SEC, and save them to a Vault.",
  },
  caselaw: {
    menu: "US case law (CourtListener)",
    chip: "Case law",
    setting: "US case law (CourtListener)",
    about: "Threads can search US court opinions and cite cases with court, date and a link. Citation checks use it too.",
  },
  eulaw: { menu: "EU law (EUR-Lex)", chip: "EU law", setting: "EU law (EUR-Lex)", about: "Threads can search EU regulations, directives and court rulings and cite articles with links." },
  statutes: {
    menu: "US Code and CFR (govinfo)",
    chip: "Statutes",
    setting: "US Code and federal regulations (govinfo)",
    about: "Threads can search and cite sections of the US Code and the Code of Federal Regulations.",
  },
};

export const NO_SOURCES: OutsideSources = { web: false, edgar: false, caselaw: false, eulaw: false, statutes: false };

/** Read the sources from a request body or stored JSON. Anything not exactly true is off. */
export function pickSources(value: unknown): OutsideSources {
  const v = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  return Object.fromEntries(OUTSIDE.map((k) => [k, v[k] === true])) as OutsideSources;
}

export const anySource = (s: OutsideSources) => OUTSIDE.some((k) => s[k]);
