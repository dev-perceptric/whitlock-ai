# Running Whitlock

How to run the production server: settings, files, backups, background jobs and AI limits.
All settings go in `deploy/app.env` on the server (it is never in git). `deploy.sh` reads it on each deploy.

## Settings

| Setting | What it does |
|---|---|
| `ANTHROPIC_API_KEY` | Turns on real AI. Without it the app runs in demo mode, except for firms that added their own key. |
| `ANTHROPIC_ZDR` | `on` only if Whitlock's Anthropic organization has a zero data retention agreement. Shown in Settings. |
| `AI_MONTHLY_TOKEN_LIMIT` | Tokens each firm may use per month. Empty or 0 means no limit. One firm can have its own limit: `UPDATE organizations SET settings = settings \|\| '{"ai_token_limit": 5000000}' WHERE id = '...'`. |
| `AI_PRICE_INPUT`, `AI_PRICE_OUTPUT` | US dollars per million tokens, for the cost estimate on Settings, AI use. Only needed when `ANTHROPIC_MODEL` is set to another model. Without them, that page shows tokens and no cost. |
| `AI_PRICE_CACHE_READ`, `AI_PRICE_CACHE_WRITE` | Optional. Prices for reused and saved input. They default to 0.1 and 1.25 times the input price. |
| `S3_BUCKET`, `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Cloud file storage. Empty means files stay on the server's disk. |
| `CLARITIA_API_KEY`, `CLARITIA_WEBHOOK_SECRET` | Every email: invites, password resets, notices and trial emails. `deploy/emails.sh` makes both. Empty means the invite link is shown so it can be copied and sent by hand. |
| `CONNECTOR_KEY` | Encrypts connector tokens. `deploy.sh` creates it once. Never change it, or saved connections stop working. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_API_KEY`, `GOOGLE_APP_ID` | Google Drive connector. See [CONNECTORS.md](CONNECTORS.md). |
| `MS_CLIENT_ID`, `MS_CLIENT_SECRET`, `MS_TENANT` | SharePoint and OneDrive connector. See [CONNECTORS.md](CONNECTORS.md). |
| `JOB_WORKERS` | How many background jobs run at once (default 6). |

## Email

Claritia, our own email service on the same server, sends every Whitlock email. To turn it on or replace the key:

```bash
bash /docker/whitlock/deploy/emails.sh
```

It asks which Claritia account should own the workspace and which address the emails come from, lists the DNS records to add and waits for them. Then it sends a test email, saves the key and the webhook secret in `deploy/app.env` and restarts Whitlock. It is safe to stop and run again. Add `new-key` at the end to replace the key.

Bounces and spam reports come to `/api/email/events` and show in the app's log with the email's id. The addresses are in Claritia, under Emails, Transactional, Logs.

## Cloud file storage

Use Cloudflare R2 or OVH Object Storage. Both speak the S3 API.

1. Make a **private** bucket, for example `whitlock-files`.
2. Make an access key that can read and write only that bucket.
3. Add to `deploy/app.env`:

   ```
   S3_BUCKET=whitlock-files
   S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com   # R2
   # S3_ENDPOINT=https://s3.gra.io.cloud.ovh.net                # OVH (Gravelines)
   S3_REGION=auto                                               # R2; for OVH use the region, like gra
   S3_ACCESS_KEY_ID=...
   S3_SECRET_ACCESS_KEY=...
   ```

4. Deploy. Then copy the files already on disk into the bucket (safe to run again):

```bash
docker compose -p whitlock exec app node scripts/copy-storage.ts
```

5. Open a few old files in the app to check they still download. After that the `files` volume can be removed.
6. Let the browser upload straight to the bucket. Large uploads (zips up to 1 GB) go from the
   browser to the bucket, so the bucket needs a CORS rule for the app's address:

   ```json
   [{ "AllowedOrigins": ["https://app.askwhitlock.com"], "AllowedMethods": ["PUT"], "AllowedHeaders": ["*"], "MaxAgeSeconds": 3600 }]
   ```

   On R2 paste it under the bucket's Settings, CORS policy. On OVH or any S3 tool:

   ```bash
   aws s3api put-bucket-cors --endpoint-url "$S3_ENDPOINT" --bucket whitlock-files --cors-configuration '{"CORSRules":[{"AllowedOrigins":["https://app.askwhitlock.com"],"AllowedMethods":["PUT"],"AllowedHeaders":["*"],"MaxAgeSeconds":3600}]}'
   ```

   `/api/health` then shows `"browserUploads": true`. When the rule is missing it shows `false`,
   and admins see a warning on the Settings page. It does not change `ok`, since the rest of the app still works.

## Disk space

Each deploy builds on the server, then clears build files that nothing has used for 3 days, for every app there.

## Backups

The `backup` service dumps the database every night into the `backups` volume and keeps 30 days.
A deploy restarts it when `deploy/backup.sh` has changed, so the new script is used from the next dump on.
When cloud storage is on, the app copies each new dump to the bucket under `backups/` within an hour,
and removes copies older than 30 days. Files in the bucket are the off-server copy.

**Restore** (tested on a copy of the database):

1. Get the dump: from the `backups` volume, or download `backups/whitlock-YYYYMMDD.dump` from the bucket.
2. Stop the app: `docker compose -p whitlock stop app`.
3. Restore into a fresh database:

```bash
docker compose -p whitlock exec -T db psql -U postgres -c "DROP DATABASE IF EXISTS whitlock_restore" -c "CREATE DATABASE whitlock_restore OWNER whitlock_app"
```

```bash
docker compose -p whitlock exec -T db pg_restore -U postgres -d whitlock_restore --no-owner --role=whitlock_app < whitlock-YYYYMMDD.dump
```

4. Check the row counts look right, then swap the names:

```bash
docker compose -p whitlock exec -T db psql -U postgres -c "ALTER DATABASE whitlock RENAME TO whitlock_old" -c "ALTER DATABASE whitlock_restore RENAME TO whitlock"
```

5. Start the app: `docker compose -p whitlock start app`. Keep `whitlock_old` for a few days, then drop it.

Row-Level Security settings are part of the dump, so firms stay apart after a restore.

The rows of the case library are not in the dump, because they are public and can be loaded again. After a
restore, start "Load case library" once more (`docs/CASE-LIBRARY.md`).

## Background jobs

Workflow runs, review table fills, OCR, connector sync and backup copies run as jobs in the `jobs` table.
When a deploy stops the server, it hands its running jobs back, and the new server picks them up within about 20 seconds.
This doesn't use up one of a job's tries. If the server crashes instead, its jobs are picked up again within 5 minutes.
A job that was already on its last try is marked failed, and the person sees that the work stopped and can start it again.

See what is queued or failed:

```bash
docker compose -p whitlock exec -T db psql -U postgres -d whitlock -c "SELECT kind, status, attempts, error, updated_at FROM jobs WHERE status <> 'done' ORDER BY updated_at DESC LIMIT 20"
```

## Scanned PDFs (OCR)

Each page of a PDF is checked on its own. When a page has almost no text, Claude reads its image. Only
those pages are cut out of the file and sent, 10 per request, so long scans and PDFs that mix typed and
scanned pages both work. The file shows "processing" until it is done, then a note that says which pages
came from OCR, which had no text, and which were too big to send (over about 22 MB for one page).
OCR needs `ANTHROPIC_API_KEY`. OCR tokens count toward the firm's monthly limit.

## Uploads that stop halfway

If the server restarts while it reads an upload, the next run carries on with the same document and the
same stored file. When reading fails for good, the file shows an error and a Retry button. Zips inside
zips are opened five levels deep. Anything deeper is refused with a message.

## What is read from a Word file

The main text, then footnotes, endnotes, page headers, page footers and comments. Each of these has its
own labelled section after the main text. Files that came in before this was added keep their old text
until they're uploaded again.

## Spaces and guests

A Space shares chosen files, threads and drafts from one matter with people outside the firm.

- When a Vault moves to another matter, everything shared from it leaves the old matter's Spaces.
- Guests sign in only through a one-time invite link. It expires after 7 days. Opening the link shows a page with a button; the button uses the link up, so email scanners that open links do not.
- Turn email on (see [Email](#email)) to email invites. Without them the invite link is shown on the Space page to copy and send by hand.
- Guest sign-ins use their own cookies (`wl_guest_<space id>`, one for each Space) and the `guest_sessions` table. A guest never gets a firm session, so every firm page and API is closed to them.
- Revoking a guest deletes their sessions and any unused link at once.
- Guest uploads are stored under `<firm>/space-uploads/` in file storage until a firm member files them into a Vault.
- A shared thread or draft is a copy from the moment it was shared. Later messages and edits stay private until someone shares it again.
- Guest questions use only the files shared in the Space, and count toward the firm's monthly AI limit.

## Connectors

Google Drive and Microsoft 365 imports need `CONNECTOR_KEY` and each service's app keys.
Setup steps are in [CONNECTORS.md](CONNECTORS.md). Linked files are checked every hour by the
`connector-sync` job.

## Word add-in

The task pane is at `/word` and the manifest at `/word/manifest.xml`. Only `/word` may be shown
in a frame, and only by Office sites. Install steps are in [WORD-ADDIN.md](WORD-ADDIN.md).

## Outlook add-in and inbox triage

The task pane is at `/outlook` and the manifest at `/outlook/manifest.xml`. Install steps and
the daily `inbox-triage` job are in [OUTLOOK-ADDIN.md](OUTLOOK-ADDIN.md).

## Drafting sets

Clauses, closing checklists and document sets are described in [DRAFTING.md](DRAFTING.md).
Document sets are drafted by the `document-set` job, which runs once per set (no retries). If a
restart stops it part way, the next worker marks the set as failed and asks the person to start it again.

## Contract date alerts

Alerts go out 90, 30 and 7 days before a date in a Vault of signed contracts. They go to the matter's
team, or to the person who made the Vault if there's no team. If none of them can get it, the firm's
admins do. Only current members who can open the Vault are told. A date marked done stays done when
the contract is read again, and it leaves the calendar link.

## iManage and NetDocuments

Setup and the list of API paths to check against a sandbox are in [DMS.md](DMS.md).
- The hourly `connector-sync` job first imports new files from linked matter workspaces, then checks
  every linked file for a new version.
- A workspace link uses the sign-in of the person who linked it. If they disconnect, the link shows
  an error until someone links it again.
- Saving back always uses the saving person's own sign-in.

## Litigation facts and dockets

Facts, chronology and docket sync are described in [LITIGATION.md](LITIGATION.md).
- Facts are read by the `facts` job, once per run (no retries). A failed run shows its error on the facts page.
- `docket-sync-all` runs every 6 hours and queues a `docket-sync` job per linked docket.
- `COURTLISTENER_STORAGE_URL` sets where free RECAP PDFs are fetched from (default
  `https://storage.courtlistener.com`). Only paths under `recap/` ending in `.pdf` are fetched.
- If CourtListener refuses the docket-entries API (403), the sync falls back to the RECAP search
  API, which returns up to 3 documents per entry.
- A sync error is saved on the link and shown on the matter page.

## A firm's own Anthropic key

- The firm owner adds it in Settings, AI. Whitlock checks it with Anthropic (lists one model)
  before saving, seals it with `CONNECTOR_KEY` and shows only its last 4 characters after that.
- With a key, every AI call for that firm uses it: chat, reviews, jobs and the add-ins. The
  plan's monthly AI allowance does not apply, since Anthropic bills the firm. Tokens are still
  counted on the usage page. Public market indexing always uses Whitlock's key.
- The owner can tick "zero data retention" when the firm's Anthropic organization has that
  agreement. Settings then says which retention terms apply.
- A key change reaches every request at once (the key is read per request, one row).
- If a saved key can't be opened (for example, `CONNECTOR_KEY` changed), AI is off for that firm until the owner adds the
  key again or stops using it. It never falls back to Whitlock's key. Owners get a notice, at most once a day.
- Tokens used on the firm's key never count toward the plan's allowance, also after the key is removed.
- Removing the key sends AI back to Whitlock's key and the plan allowance.

## Compare to market and translation

Described in [MARKET.md](MARKET.md).
- `MARKET_INDEX_PER_TYPE` sets how many new public contracts of each type the weekly
  `market-index` job adds. 0 (the default) turns it off. Staff can start a run now from `/staff`.
- EDGAR asks for no more than 10 requests a second; the job waits 120 ms between calls.
- `clause-index` reads a firm's contracts (up to 200 a run) for its own numbers. It is queued
  when someone compares a contract and some of the firm's contracts are new or changed.
- Translation runs in the request (up to 5 minutes). Long files are sent in batches of about
  12,000 characters.

## Reading files safely

- Each uploaded file is read in its own thread, for up to 3 minutes and 1 GB of memory, two files at a time. A broken or
  hostile file fails with a clear message, and the rest of the app keeps running. The limits are in `lib/parse-away.ts`.
- `npm run build` and `npm run dev` make that reader (`scripts/parse-worker.out.mjs`). If the file is missing, files are
  read in the main process, without the limits. Tests run that way.
- Calls to outside services give up after 30 seconds, or 5 minutes for whole files. The limits are in `lib/outbound.ts`.
- New versions of a file go through the same upload path as new files, so they can be up to 200 MB.

## Security monitoring

- **Uptime:** point an uptime monitor (Better Stack, UptimeRobot or similar) at `https://app.askwhitlock.com/api/health` every minute, and have it page the on-call phone. It returns 200 with `{"ok": true, ...}`, or 503 when the database, the bucket or the job queue fails.
- **Error tracker:** create a Sentry (or GlitchTip) project and set `SENTRY_DSN`. Only the error type, our code location and the route are sent, never the error message, so no client text leaves the server.
- **Content Security Policy:** it starts as report-only. Watch the server log for lines that start with `csp` for a week (`docker compose logs app | grep "^csp"`). When there are none from normal use, set `CSP_ENFORCE=on` and restart.
- **One line to expect:** opening a Word file logs `csp blocked: script-src blocked eval`. A library checks for a browser feature that way and carries on without it, so nothing breaks.
- **Rate limits:** AI and import routes allow 20 requests a minute per person and 120 per firm. Change them with `RATE_PER_PERSON_MINUTE` and `RATE_PER_FIRM_MINUTE`.
- **CI checks:** `.github/workflows/security.yml` runs a dependency audit, a secret scan, CodeQL and the tests on every pull request. To block merges when they fail, mark them as required checks in the branch protection rule for `main`.
- **Nightly cleanup:** a background job runs once a day to apply retention rules, delete firms past their 30 days, and remove export files after 24 hours.

## Personal injury cases

Cases, medical facts and demand letters are described in [INJURY.md](INJURY.md).
- Medical records are read by the same `facts` job as litigation facts. Long files are read in parts, three at a time.
- Limitations alerts go out with the daily date alerts job. Each date and lead time is sent once.
- Migration `030_injury.sql` only adds tables and columns, and replaces the legal hold function so it covers the new tables.
