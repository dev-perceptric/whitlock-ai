# Whitlock

AI workspace for law firms. Each firm gets its own private space with:

- **Chat**: ask legal questions, or ask about the files in a Vault. Answers cite the file, and the page of a PDF or the section of a Word file. A quote that cannot be found in the file is flagged. You can stop an answer, try again, and copy it with its sources. Attach files to a question, ask about one part of an answer, check a file against a playbook, or ask for suggested edits that download as tracked changes in Word.
- **Vault**: folders of PDF, Word, Excel, PowerPoint, text and email files. Click a citation to see the quote marked on the real PDF or Word page. Rename files, or download several as one zip. Read any file with an outline, search and larger text. Edit a Word file in place, and each save is a new version with your changes tracked. Accept or reject the tracked changes in a Word file, and open any older version.
- **Review tables**: ask the same questions of every file in a Vault. Each cell shows the answer, the exact quote and the page. Run one cell again, change a column, or let Whitlock write the question. Edits made by hand are kept. Export to Excel (with a Sources sheet) or CSV.
- **Playbooks**: your negotiation rules. Import the guide you already have, then check a contract against it. A rule Whitlock could not check is marked as not checked.
- **Personal injury cases**: read medical records into a chronology, add up the bills, see what's missing, write the letters that ask for it, watch the limitations date, and draft a demand letter that cites the records. See [docs/INJURY.md](docs/INJURY.md).
- **Workflows**: saved step-by-step prompts (NDA review, deposition summary, lease abstract, medical timeline). Run one on a Vault file or on pasted text.
- **Settings**: rename the firm, add or remove members, and read the audit log. See AI use and cost by matter and person, export one matter with a fingerprint for every file, and hand over a leaver's work.

Built with Next.js 16, Postgres and Claude.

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
| `npm test` | All tests. Needs `TEST_DATABASE_URL` pointing at a throwaway database. The two files that empty the job queue run first, on their own, so they never pick up another test's jobs |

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
| Admin | Rename the firm, add and remove members, delete Vaults, change any workflow, read the audit log |
| Member | Use Chat, Vault, review tables and workflows. Change or delete the workflows they made |

Chats are private to the person who started them. Workflows are shared across the firm. Who sees a Vault, and the review tables in it, depends on how the Vault is shared.

## Code map

```
app/(app)/      pages behind sign-in (chat, vault, workflows, settings)
app/api/        JSON routes, all wrapped in route() from lib/http.ts
lib/db.ts       Postgres pool, withOrg(), withTx()
lib/auth.ts     sessions, passwords, current firm
lib/ai.ts       all Claude calls, plus demo mode
lib/parse.ts    reading a file's text, chunking
lib/parse-away.ts reads each file in its own thread, with time and memory limits
lib/outbound.ts calls to outside services, with a time limit
lib/word-text.ts reads a Word file: clause numbers, headings, tables and pages
lib/word-edit.ts saves typed edits as tracked changes
lib/reread.ts reads older Word files again, once, to add their clause numbers
lib/tracked-changes.ts lists, accepts and rejects tracked changes in a Word file
lib/usage-report.ts AI use and cost by matter, person and kind of work
lib/handover.ts moves a leaver's work to a colleague
lib/office-text.ts text from Excel and PowerPoint
lib/file-tools.ts rename files, download several as a zip
lib/pdf-pages.ts the PDF page viewer (pdf.js)
lib/word-pages.ts the Word page viewer (docx-preview)
lib/vaults.ts   uploads and passage search
lib/review.ts   review table runs
lib/review-export.ts Excel and CSV
lib/chats.ts    chat messages
lib/workflows.ts workflow runs
db/migrations/  SQL schema with RLS
```

## Deploy (OVH)

Whitlock runs on the shared OVH server (149.56.19.140) next to RiseLocale. The homepage and public pages are at
**askwhitlock.com**, and the app is at **app.askwhitlock.com**. `lib/site.ts` decides which address shows what.
Every push to `main` deploys it (`.github/workflows/deploy.yml`).

| File | What it does |
| --- | --- |
| `Dockerfile` | Builds the app image. On start it runs migrations, then the server |
| `deploy/docker-compose.yaml` | Postgres and the app. No host ports: the server's Traefik serves it over HTTPS |
| `deploy/db-init.sh` | Makes the app's database user (not a superuser) when the database is new |
| `deploy/settings.env` | Non-secret settings, such as the domain |
| `deploy/deploy.sh` | Runs on the server: creates secrets once, writes `.env`, builds and starts the stack |

On the server the stack lives in `/docker/whitlock` as the Compose project `whitlock`.
Database passwords are made on the server in `deploy/secrets.env` and never leave it.

One-time setup:

1. Add the repo secret `OVH_SSH_KEY`: the same deploy key the RiseLocale repo uses.
2. Add DNS A records for `askwhitlock.com`, `www.askwhitlock.com` and `app.askwhitlock.com`, all to `149.56.19.140`. Do this before
   the first deploy, because the certificates need the addresses to work.
3. To turn on AI, put `ANTHROPIC_API_KEY=...` in `/docker/whitlock/deploy/app.env` on the server, then deploy again.

## Limits in this version

- Scanned PDFs are read with AI (OCR), which needs `ANTHROPIC_API_KEY`. Without it they are marked "no text found".
- The page viewer is for PDF and Word files. Excel and PowerPoint files show their text. Word pages are drawn in the browser, so line and page breaks can differ a little from Word.
- Costs on the usage page are estimates from list prices. They start from the day this version is installed.
- Stopping an answer works when one copy of the app runs, because running answers are kept in memory.
- Search uses Postgres full-text search. Small Vaults send every passage to the AI.
- Files are stored on local disk unless `S3_BUCKET` is set (S3, R2 or OVH Object Storage).

See `docs/PLAN.md` for what comes next.
