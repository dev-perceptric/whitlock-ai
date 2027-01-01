# Compare to market and translation

## Compare to market

On a document page, **Compare to market** reads the contract's market terms and compares
each one to public contracts and to the firm's own contracts.

Terms read (lib/clause-values.ts):

| Term | Value | Compared as |
| --- | --- | --- |
| Cap on liability | "1x fees", "Fixed amount ($1,000,000)", "Uncapped" | a multiple of fees |
| Governing law | a US state, England and Wales, Ontario | a choice |
| Payment terms | "30 days" | days |
| Notice to end for convenience | "60 days" | days |
| Automatic renewal | "Renews automatically" or "No automatic renewal" | a choice |
| Initial term | "36 months" | months |

Each value comes with the sentence it was read from. With an AI key, Claude reads the values
and any value whose quote is not in the contract is dropped. Without a key, keyword rules read them.

### Public contracts

- Source: SEC EDGAR full-text search, exhibit 10 (material contracts) in 8-K, 10-K and 10-Q
  filings. Searches: "master services agreement", "license agreement", "employment agreement",
  "credit agreement", "lease agreement".
- An exhibit is kept only when Whitlock reads it as that kind of contract.
- Stored in `market_contracts` and `market_clauses`. These tables are shared by every firm and
  hold only public filings.
- The weekly `market-index` job adds `MARKET_INDEX_PER_TYPE` new contracts of each type.
- Links always point at sec.gov.

### The firm's own contracts

- Values are stored per document in `clause_values` (row-level security by firm).
- Only contracts in Vaults the person can see count. Ethical walls apply, so a walled person
  never sees numbers from the walled matter.
- The contract being compared is never compared with itself.
- `clause-index` reads new and changed contracts (by version) in the background. A contract that can't
  be read is skipped, and tried again a day later.

### What the panel shows

For each term: this contract's value and quote, then the public spread and the firm's spread.
Each spread shows a summary ("80% of 400 public services agreements use 1x to 2x fees"), the
five most common values, whether this contract is lower, usual or higher than the middle half,
and three examples closest to this contract.

## Translation

- **Document page > Translate**: makes a Word copy in another language. Save it to the same
  Vault folder ("Contrat (English).docx") or download it.
- Word files keep their layout. Each paragraph keeps its style (so headings stay headings),
  its numbering and the formatting of its first run; tables, headers, footers and footnotes are
  translated in place. A paragraph that had several runs (say a bold lead-in) becomes one run.
- PDFs and other files become a simple Word file of their translated text.
- **Translate** under an answer in a thread, and above a cited quote in the document panel,
  translates that text in place. The original stays on screen.
- Languages: English, French, German, Spanish, Italian, Portuguese, Dutch, Japanese, Chinese.
- Without an AI key a small French to English glossary is used and the result says so.

## Not done

- State statutes (Phase 6 step 9.1) wait on a decision about the data source.
