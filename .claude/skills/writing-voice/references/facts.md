# Facts about Whitlock

Read the source each time. Features and prices change, and this file does not repeat them.

| Fact | Source |
| --- | --- |
| Prices, trial, storage, sign-in | `lib/plans.ts`, `lib/plan-details.ts` |
| Ready-made workflows | `lib/templates.ts` |
| Features and limits | `lib/platform.ts` |
| Use cases, practice areas, industries | `lib/use-cases.ts`, `lib/practice-areas.ts`, `lib/industries.ts` |
| Security | `docs/SECURITY.md`, `lib/trust.ts`. A line marked `[confirm]` is not a fact yet |
| Terms and privacy | `app/terms`, `app/privacy` |
| Button names | the screen in `app/(app)` or `components` |
| Product demos | `components/demo/demos.ts` |

In an article, write `{starter}`, `{firm}` and `{trial}`. The page fills in the current values.

## Never claim

| Claim | What is true |
| --- | --- |
| HIPAA compliant, or ready for medical records | There is no business associate agreement yet. The terms do not allow protected health information |
| All data is encrypted at rest | The database disk is not confirmed. See `docs/SECURITY.md` |
| Westlaw, Lexis or a citator | It has neither |
| It calculates discovery deadlines, serves papers or files with a court | It does none of these |
| It gives legal advice or replaces a lawyer | A lawyer checks the work |
| Customers, reviews, ratings, time saved or accuracy figures | Only what the person asking has supplied, with proof |

If one of these changes, change the product's own files first, then this table.
