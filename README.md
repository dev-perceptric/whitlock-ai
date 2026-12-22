# Whitlock

AI workspace for law firms. Each firm gets its own private space with:

- **Chat**: ask legal questions, or ask about the files in a Vault. Answers cite the file and page.
- **Vault**: folders of PDF, DOCX, TXT and MD files. Click a citation to see the quote on its page.
- **Review tables**: ask the same questions of every file in a Vault. Each cell shows the answer, the exact quote and the page. Export to CSV.
- **Personal injury cases**: read medical records into a chronology, add up the bills, watch the limitations date, and draft a demand letter that cites the records. See [docs/INJURY.md](docs/INJURY.md).
- **Workflows**: saved step-by-step prompts (NDA review, deposition summary, lease abstract, medical timeline). Run one on a Vault file or on pasted text.
- **Settings**: rename the firm, add or remove members, and read the audit log.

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
app/(app)/      pages behind sign-in (chat, vault, workflows, settings)
app/api/        JSON routes, all wrapped in route() from lib/http.ts
lib/db.ts       Postgres pool, withOrg(), withTx()
lib/auth.ts     sessions, passwords, current firm
lib/ai.ts       all Claude calls, plus demo mode
lib/parse.ts    file checks, text extraction per page, chunking
lib/vaults.ts   uploads and passage search
lib/review.ts   review table runs and CSV
lib/chats.ts    chat messages
lib/workflows.ts workflow runs
db/migrations/  SQL schema with RLS
```

## Deploy (OVH)

Whitlock runs on the shared OVH server (149.56.19.140) at **app.askwhitlock.com**, next to RiseLocale.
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
2. Add a DNS A record: `app.askwhitlock.com` to `149.56.19.140`.
3. To turn on AI, put `ANTHROPIC_API_KEY=...` in `/docker/whitlock/deploy/app.env` on the server, then deploy again.

## Limits in this version

- Scanned PDFs with no text layer are marked "no text found". OCR is not built yet.
- Search uses Postgres full-text search. Small Vaults send every passage to the AI.
- Long jobs (review tables, workflows) run inside the web request. Review tables run in batches of 24 cells.
- Files are stored on local disk. Use a persistent disk in production, or swap `lib/storage.ts` for S3/R2.
- No email, no password reset, no login rate limit yet.

See `docs/PLAN.md` for what comes next.
