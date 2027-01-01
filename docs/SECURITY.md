# Security at Whitlock

How Whitlock protects firm data. Use this page to answer security questionnaires. Items marked **[confirm]** depend on how the server is set up and must be checked before you send this to a firm.

## Where data lives

| Data | Where | Protection |
|---|---|---|
| Accounts, matters, threads, review tables, audit log | PostgreSQL on Whitlock's OVH Cloud server | Row-Level Security keeps each firm's rows apart. The app connects as a user that cannot skip it. |
| Uploaded files and file versions | S3-compatible bucket (OVH Object Storage or Cloudflare R2) | Private bucket. Files are only reached through the app, which checks access on every request. |
| Database backups | Nightly dump on the server, copied to the bucket | Kept 30 days, then deleted. |
| Drive and OneDrive tokens, two-step secrets | Database, sealed | AES-256-GCM with a key (`CONNECTOR_KEY`) that lives only in the server's environment, never in the database. |
| Passwords | Database | bcrypt hashes. Plain passwords are never stored or logged. |
| Session, invite, reset and add-in tokens | Database | Only a SHA-256 hash is stored. A copy of the database cannot be used to sign in. |

## In transit

- All traffic uses HTTPS (TLS 1.2 or newer) through Traefik with Let's Encrypt certificates. Plain HTTP redirects to HTTPS **[confirm]** on the Traefik entry point.
- Calls to Anthropic, Stripe, Claritia (our own email service), Google and Microsoft use HTTPS.

## At rest

- The bucket encrypts stored objects on the provider's side. **[confirm]** that server-side encryption is turned on for the bucket.
- The database disk: **[confirm]** whether the OVH server's disk is encrypted. If it is not, move the database to a managed database with encryption at rest, or turn on disk encryption, before telling firms data is encrypted at rest.
- Secrets in the database (tokens, two-step secrets) are encrypted by the app as above, whatever the disk does.

## AI

- Whitlock calls Anthropic's API. Under Anthropic's commercial terms, API data is not used to train models.
- Only the text needed for a question is sent: the question, earlier turns of the thread, and passages from the firm's own files.
- Each firm has a monthly token cap, and costly routes have per-person and per-firm rate limits (20 and 120 requests a minute by default).

## Access control

- Firms are kept apart by Row-Level Security in the database, checked by an automated test on every change.
- Roles: owner, admin, member. Ethical walls block people from a matter, admins included. The audit log and its CSV leave out that matter for them, and say that some entries are hidden.
- A workflow run is filed under the matter its files belong to, so that matter's walls and legal hold cover it.
- Two-step sign-in (TOTP) for any person, and firms can require it.
- Single sign-on: Google, Microsoft and SAML, with SCIM for adding and removing people. Firms can require SSO.
- Sessions end after a set time and after idle time, both chosen by the firm. Admins can sign a person out everywhere.
- Sign-in tries are rate limited per email and per IP address.

## Application security

- Every write request must come from Whitlock's own site (Origin check), which stops cross-site form attacks.
- Content Security Policy on every page: only Whitlock's own scripts run, each page load gets a fresh nonce, and no other site can frame Whitlock (the Word add-in can only be framed by Office). It starts in report-only mode; set `CSP_ENFORCE=on` after a week with no reports.
- Security checks on every pull request: dependency audit, secret scan (gitleaks), static code scan (CodeQL), and the full test suite.
- Server errors go to an error tracker (set `SENTRY_DSN`) with error messages left out, so no client text or file contents leave the server.
- `/api/health` checks the database, the bucket and the job queue, for an uptime monitor.

## Audit and data controls

- Every sign-in, file action, share, setting change and AI action is in the audit log, kept for at least 7 years and searchable by person, action, matter and date. Admins can export it to CSV.
- Legal hold stops anything in a matter from being deleted, by people or by retention rules.
- Deleting a workflow that other people have run hides it and keeps its runs, so nobody loses results.
- Retention rules delete a closed matter's work after a set number of days, with each deletion audited.
- Owners can export everything (all files with versions, threads, review tables and the audit log) at any time.
- Closing a firm deletes every row and file 30 days later. Backups age out within another 30 days.

## Who at Perceptric can reach production

**[confirm]** and keep this list current:

| Person | Access | How |
|---|---|---|
| (name) | Server (SSH), database, bucket | SSH key, no passwords |
| GitHub Actions deploy | Copies code to the server and restarts it | `OVH_SSH_KEY` secret in GitHub |

Rules: production access only by SSH key; keys are removed the day a person leaves; no one reads firm data except to fix a problem the firm reported, and each such look is written down.

## Subprocessors

| Company | What for | Data it sees |
|---|---|---|
| Anthropic | AI answers | Questions and passages from files, per request |
| OVH Cloud | Server, database, backups, file storage | All stored data (encrypted where noted) |
| Cloudflare (if R2 is used for storage) | File storage | Stored files |
| Amazon Web Services | Email (invites, sign-in codes, notices) | Names and email addresses |
| Stripe | Billing | Billing contact and card (Whitlock never sees card numbers) |
| Google, Microsoft | Sign-in and file import, only when a firm turns them on | Sign-in identity, files the person picks |

## Reporting a problem

Email security@askwhitlock.com. **[confirm]** this mailbox exists. We answer within 2 business days.
