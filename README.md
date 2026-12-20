# Whitlock

AI workspace for law firms. Each firm gets its own private space with:

- **Matters**: personal injury cases. Upload the client's records, and Whitlock builds a medical chronology, totals the bills and spots gaps in care. Then you draft the demand letter section by section in Demand Studio and download it for Word.
- **Chat**: ask legal questions, or ask about the files in a Vault. Answers cite the file and page.
- **Vault**: folders of PDF, DOCX, TXT and MD files. Click a citation to see the quote on its page.
- **Review tables**: ask the same questions of every file in a Vault. Each cell shows the answer, the exact quote and the page. Export to CSV.
- **Workflows**: saved step-by-step prompts (NDA review, deposition summary, lease abstract, medical timeline). Run one on a Vault file or on pasted text.
- **Settings**: rename the firm, add or remove members, and read the audit log.

Built with Next.js 16, Postgres and Claude.

## Personal injury matters

Matters help you get from a stack of medical records to a demand letter you can send, and every fact keeps a link to the page it came from. Here's how the pieces fit together, so you know what to expect at each step.

1. **Create a matter.** Only the case and client names are needed at first, since you can fill in the insurer, policy limit and deadlines as you learn them. Each matter gets its own Vault for its records.
2. **Upload records and build the chronology.** Whitlock reads each document and lists the visits, diagnoses and bills with a date, a quote and a page number. It reads a few documents per request, so a big file set can take a few minutes. Facts with a missing date or a quote that didn't match the page are flagged, so it helps to check those first.
3. **Check the Specials and Gaps tabs.** Specials totals the bills by provider. Gaps lists breaks in treatment longer than 30 days, which adjusters often bring up, so you'll usually want to explain each one in the letter.
4. **Draft in Demand Studio.** The letter has five sections. You can draft each one in a standard, more persuasive or more concise tone, ask for a specific change, edit the text yourself, and approve it. Click a citation number to see its quote and open the page.
5. **Download the letter.** The .doc file opens in Word or Google Docs, with a list of sources under each section.

The statute of limitations date is one you enter yourself, because the rules differ by state and claim type. Whitlock counts down the days, and the badge turns amber under 180 days and red under 90.

Without an API key, demo mode builds the chronology from dated lines and dollar amounts and fills each section from a simple template. That's enough to try the whole flow, and adding a key switches it to real drafting.

## Run it locally

You need Node 20.9+ and Postgres 14+.

1. Create a database and a **normal** database user. Do not use a superuser or a user with `BYPASSRLS`. Postgres skips Row-Level Security for those users, so firms would not be kept apart.

   ```sql
   CREATE ROLE whitlock LOGIN PASSWORD 'whitlock' NOSUPERUSER NOBYPASSRLS;
   CREATE DATABASE whitlock OWNER whitlock;
   ```

2. Install and configure:

   ```bash
   npm install
   cp .env.example .env.local
   ```

   Edit `.env.local`. Set `ANTHROPIC_API_KEY` to turn on AI. Without it, the app runs in **demo mode**: answers come from simple keyword matching and are clearly labeled.

   Note: a `DATABASE_URL` set in your shell wins over the one in `.env.local`.

3. Create the tables, then start the app:

   ```bash
   npm run db:migrate
   npm run dev
   ```

   Open http://localhost:3000 and sign up. Signing up creates a new firm with you as its owner.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | TypeScript check |
| `npm run db:migrate` | Apply new files in `db/migrations` |
| `npm test` | Firm isolation tests. Needs `TEST_DATABASE_URL` pointing at a throwaway database |

```bash
TEST_DATABASE_URL=postgres://whitlock:whitlock@localhost:5432/whitlock_test npm test
```

## How firms are kept apart

- Every firm-owned table has an `org_id` column and a Postgres Row-Level Security policy, with `FORCE ROW LEVEL SECURITY` on. A row is visible only when `org_id` matches the `app.org_id` setting.
- All firm data goes through `withOrg(orgId, fn)` in `lib/db.ts`. It opens a transaction and sets `app.org_id` for that transaction only. With no firm set, queries return nothing.
- Links between firm tables use `(org_id, id)` foreign keys, so a row can never point at another firm's row. (Postgres foreign key checks skip RLS, so this matters.)
- The firm comes from the signed-in session and is checked against the user's membership on every request. It never comes from the URL or the request body.
- Uploaded files are stored under `storage/org/<org_id>/`.
- `tests/isolation.test.ts` checks all of this against a real database.

Users, firms, memberships and sessions are global tables. Their queries always filter by the signed-in user.

## Roles

| Role | Can do |
| --- | --- |
| Owner | Everything. Cannot be removed. |
| Admin | Rename the firm, add and remove members, delete Vaults, read the audit log |
| Member | Use Chat, Vault, review tables and workflows |

Chats are private to the person who started them. Vaults, review tables and workflows are shared across the firm.

## Code map

```
app/(app)/      pages behind sign-in (matters, chat, vault, workflows, settings)
app/api/        JSON routes, all wrapped in route() from lib/http.ts
lib/db.ts       Postgres pool, withOrg(), withTx()
lib/auth.ts     sessions, passwords, current firm
lib/ai.ts       all Claude calls, plus demo mode
lib/parse.ts    file checks, text extraction per page, chunking
lib/vaults.ts   uploads and passage search
lib/review.ts   review table runs and CSV
lib/chats.ts    chat messages
lib/workflows.ts workflow runs
lib/matters.ts  PI matters: chronology runs, specials, gaps, demand drafts, Word export
db/migrations/  SQL schema with RLS
```

## Limits in this version

- Scanned PDFs with no text layer are marked "no text found". OCR is not built yet.
- Search uses Postgres full-text search. Small Vaults send every passage to the AI.
- Long jobs (review tables, workflows, chronologies) run inside the web request. Review tables run in batches of 24 cells, and chronologies read 3 documents per request.
- A chronology reads up to about 100K tokens of each document. Longer files are cut, and the Documents tab says so.
- Files are stored on local disk. Use a persistent disk in production, or swap `lib/storage.ts` for S3/R2.
- No email, no password reset, no login rate limit yet.

See `docs/PLAN.md` for what comes next.
