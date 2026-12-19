# Running Whitlock

How to run the production server: settings, files, backups, background jobs and AI limits.
All settings go in `deploy/app.env` on the server (it is never in git). `deploy.sh` reads it on each deploy.

## Settings

| Setting | What it does |
|---|---|
| `ANTHROPIC_API_KEY` | Turns on real AI. Without it the app runs in demo mode. |
| `AI_MONTHLY_TOKEN_LIMIT` | Tokens each firm may use per month. Empty or 0 means no limit. One firm can have its own limit: `UPDATE organizations SET settings = settings \|\| '{"ai_token_limit": 5000000}' WHERE id = '...'`. |
| `S3_BUCKET`, `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Cloud file storage. Empty means files stay on the server's disk. |
| `RESEND_API_KEY`, `EMAIL_FROM` | Sends Space invite emails. Empty means the invite link is shown so it can be copied and sent by hand. |
| `CONNECTOR_KEY` | Encrypts connector tokens. `deploy.sh` creates it once. Never change it, or saved connections stop working. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_API_KEY`, `GOOGLE_APP_ID` | Google Drive connector. See [CONNECTORS.md](CONNECTORS.md). |
| `MS_CLIENT_ID`, `MS_CLIENT_SECRET`, `MS_TENANT` | SharePoint and OneDrive connector. See [CONNECTORS.md](CONNECTORS.md). |
| `JOB_WORKERS` | How many background jobs run at once (default 6). |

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

## Backups

The `backup` service dumps the database every night into the `backups` volume and keeps 30 days.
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

## Background jobs

Workflow runs, review table fills, OCR, connector sync and backup copies run as jobs in the `jobs` table.
If the server restarts, jobs it was running are picked up again within 5 minutes and carry on where they stopped.

See what is queued or failed:

```bash
docker compose -p whitlock exec -T db psql -U postgres -d whitlock -c "SELECT kind, status, attempts, error, updated_at FROM jobs WHERE status <> 'done' ORDER BY updated_at DESC LIMIT 20"
```

## Scanned PDFs (OCR)

When a PDF has almost no text, Claude reads the page images, 10 pages per request. The file shows
"processing" until it is done, then a note that its text came from OCR. OCR needs `ANTHROPIC_API_KEY`.
OCR tokens count toward the firm's monthly limit.

## Spaces and guests

A Space shares chosen files, threads and drafts from one matter with people outside the firm.

- Guests sign in only through a one-time invite link. It expires after 7 days. Opening the link shows a page with a button; the button uses the link up, so email scanners that open links do not.
- Set `RESEND_API_KEY` and `EMAIL_FROM` (a sender on a domain verified in Resend) to email invites. Without them the invite link is shown on the Space page to copy and send by hand.
- Guest sign-ins use their own cookie (`wl_guest`) and the `guest_sessions` table. A guest never gets a firm session, so every firm page and API is closed to them.
- Revoking a guest deletes their sessions and any unused link at once.
- Guest uploads are stored under `<firm>/space-uploads/` in file storage until a firm member files them into a Vault.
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
Document sets are drafted by the `document-set` job, which runs once per set (no retries).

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

## Compare to market and translation

Described in [MARKET.md](MARKET.md).
- `MARKET_INDEX_PER_TYPE` sets how many new public contracts of each type the weekly
  `market-index` job adds. 0 (the default) turns it off. Staff can start a run now from `/staff`.
- EDGAR asks for no more than 10 requests a second; the job waits 120 ms between calls.
- `clause-index` reads a firm's contracts (up to 200 a run) for its own numbers. It is queued
  when someone compares a contract and some of the firm's contracts are new or changed.
- Translation runs in the request (up to 5 minutes). Long files are sent in batches of about
  12,000 characters.

## Security monitoring

- **Uptime:** point an uptime monitor (Better Stack, UptimeRobot or similar) at `https://app.askwhitlock.com/api/health` every minute, and have it page the on-call phone. It returns 200 with `{"ok": true, ...}`, or 503 when the database, the bucket or the job queue fails.
- **Error tracker:** create a Sentry (or GlitchTip) project and set `SENTRY_DSN`. Only the error type, our code location and the route are sent, never the error message, so no client text leaves the server.
- **Content Security Policy:** it starts as report-only. Watch the server log for lines that start with `csp` for a week (`docker compose logs app | grep "^csp"`). When there are none from normal use, set `CSP_ENFORCE=on` and restart.
- **Rate limits:** AI and import routes allow 20 requests a minute per person and 120 per firm. Change them with `RATE_PER_PERSON_MINUTE` and `RATE_PER_FIRM_MINUTE`.
- **CI checks:** `.github/workflows/security.yml` runs a dependency audit, a secret scan, CodeQL and the tests on every pull request. To block merges when they fail, mark them as required checks in the branch protection rule for `main`.
- **Nightly cleanup:** a background job runs once a day to apply retention rules, delete firms past their 30 days, and remove export files after 24 hours.
