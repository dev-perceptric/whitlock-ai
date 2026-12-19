# Phase 4 plan: safe to buy, easy to buy

Phase 3 (storage, matters and walls, Spaces, Agent Builder, connectors, Word add-in) is live.
Phase 4 makes Whitlock something a firm's IT team will approve and a firm can pay for alone.
It has 7 parts, split into small steps. Each step can be built, tested and merged by itself.

Size: **S** = under half a day, **M** = about a day, **L** = 2–3 days.

Rules for every step:
- Every new table has `org_id`, composite foreign keys and forced Row-Level Security, like the others. Global tables (looked up before the firm is known) go on the list in `tests/isolation.test.ts`.
- Every new API route goes through `route()`, `guestRoute()` or `wordRoute()`.
- Each step adds checks to the browser test, including "Firm B gets 404".
- The demo mode (no API key) keeps working.
- Secrets (passwords, one-time codes, SSO keys, Stripe keys) never go in the database as plain text and never show in logs.
- Every security setting change goes to the audit log.

---

## Part 0: Turn on the real services

Phase 3 was tested with fake services. This part runs it for real before anyone pays.

| # | Step | Size | Done when |
|---|---|---|---|
| 0.1 | **Keys on the server.** Add `ANTHROPIC_API_KEY`, the `S3_*` bucket settings, `RESEND_API_KEY` and `EMAIL_FROM` to `deploy/app.env`. Run `scripts/copy-storage.ts` for files already on disk. | S | Settings shows Claude connected and cloud storage. A test invite email arrives. |
| 0.2 | **Smoke test with real Claude.** One chat, one agent question, one review table, one workflow, one draft, one OCR scan, one Agent Builder run. | S | All give real answers with working citations. |
| 0.3 | **Real Word contracts.** Run the redline flow on 3 real contracts, in the web app and in the add-in. Fix any edit that fails to match. | M | 90% of planned edits apply, and the files open clean in Word. |
| 0.4 | **Real Google and Microsoft.** Make the Google OAuth client and the Microsoft Entra app (steps in `CONNECTORS.md`). Connect, import, change the file, sync. Google's "unverified app" screen is fine for the pilot. | M | A real Drive file and a real SharePoint file import and sync a new version. |
| 0.5 | **Word on 3 platforms.** Sideload the add-in in Word for the web, Windows and Mac. Check sign-in, Ask, Edit and Draft on each. | M | All 4 work on all 3. |
| 0.6 | **Google app verification.** Send the app for Google's review (needs a privacy policy page and a demo video). It takes 1–4 weeks, so start early. | S | Sent in. |
| 0.7 | **AppSource listing.** Make a Microsoft Partner Center account. Send in the Word add-in with screenshots and the privacy and support pages. | S | Sent in. |

## Part 1: Account security

Today a person signs in with a password only, and new members get a temporary password from an admin.

| # | Step | Size | Done when |
|---|---|---|---|
| 1.1 | **Slow down password guessing.** Count failed sign-ins per email and per IP address in a `login_attempts` table. After 5 fails in 15 minutes, wait 15 minutes. Same rule for guest invite links. | S | The 6th wrong password is blocked with a clear message. A right password after the wait works. |
| 1.2 | **Forgot password.** "Forgot password?" on the sign-in page emails a reset link (one use, 1 hour). Resetting ends all the person's other sessions. The page says the same thing whether or not the email exists. | M | A reset link works once. Old sessions are signed out. |
| 1.3 | **Invite members by email.** Admins invite by email instead of setting a temporary password. The link (one use, 7 days) lets the person set their own password. Pending invites show in Settings with Resend and Cancel. | M | An invited person sets a password and lands in the firm. No admin ever sees it. |
| 1.4 | **Two-step sign-in.** A person can turn on an authenticator app (TOTP). They get 10 backup codes, shown once and stored hashed. Sign-in asks for the 6-digit code after the password. | L | With two-step on, the password alone does not sign in. A backup code works once. |
| 1.5 | **Firm can require two-step.** An admin setting. People without it are sent to set it up before they can use the app. The Word add-in and its tokens follow the same rule. | M | With the setting on, a member without two-step can only reach the setup page. |
| 1.6 | **Sessions page.** Each person sees where they are signed in (browser, rough place, last used), including Word. They can sign out one or all. Admins can sign out any member everywhere. | M | "Sign out everywhere" ends web sessions and Word tokens at once. |
| 1.7 | **Session length setting.** Admins pick how long a sign-in lasts (8 hours to 30 days) and an idle timeout. | S | A session past the firm's limit has to sign in again. |

## Part 2: Single sign-on

Most firms want people to use their work account, and IT wants to remove leavers in one place.

| # | Step | Size | Done when |
|---|---|---|---|
| 2.1 | **Sign in with Microsoft or Google.** OpenID Connect buttons on the sign-in page. Match by verified email to an existing account, or join a firm that has claimed that email domain. | M | A person with a work Microsoft account signs in without a Whitlock password. |
| 2.2 | **Claim an email domain.** An admin proves the firm owns `@firm.com` with a DNS TXT record. Then new people from that domain can join the firm (if the admin allows it), and no other firm can claim it. | M | A domain shows "verified" after the TXT record is added. |
| 2.3 | **SAML SSO per firm.** Admins paste their identity provider's metadata (Okta, Entra ID, Google Workspace). Whitlock shows its own metadata URL and sign-in URL to paste back. Signed responses are checked, and replayed ones are refused. | L | Sign-in through a test Okta and a test Entra tenant works. A changed or replayed response is refused. |
| 2.4 | **Require SSO.** An admin setting. Passwords stop working for the firm's domain, except for one named break-glass owner account. | S | With SSO required, a member's password is refused and SSO works. |
| 2.5 | **User sync (SCIM 2.0).** The identity provider can add, update and remove members. Removing someone ends their sessions and Word tokens at once. Each firm gets its own SCIM token (stored hashed). | L | Removing a test user in Okta removes them from the firm within a minute. |
| 2.6 | **Guests stay separate.** Space guests keep their one-time links and never go through the firm's SSO. | S | A guest from another company can still open a Space when SSO is required. |

## Part 3: Self-serve signup and billing

A firm can find Whitlock, try it, and pay without talking to anyone.

| # | Step | Size | Done when |
|---|---|---|---|
| 3.1 | **Plans.** Write down the plans in one config: price per seat per month, monthly AI token allowance, file storage limit, and which features each plan has (for example SSO and SCIM on the top plan only). | S | Settings shows the firm's plan and its limits. |
| 3.2 | **Free trial.** New firms get 14 days on the middle plan. A banner shows the days left. When the trial ends, the firm can read and download its files, but cannot ask, run or upload until it pays. | M | A firm past its trial sees the paywall on new work and can still download everything. |
| 3.3 | **Stripe checkout.** "Upgrade" in Settings opens Stripe Checkout for the plan and seat count. A Stripe webhook (signature checked) turns the plan on. | M | A test card payment turns on the plan within seconds. |
| 3.4 | **Seats follow members.** Adding or removing a member changes the Stripe seat count, with proration. Admins see the new price before they confirm. | M | Adding a 6th member raises the bill to 6 seats. |
| 3.5 | **Billing portal.** "Manage billing" opens Stripe's customer portal for cards, invoices and tax ids. Only owners can open it. | S | An owner downloads an invoice. A member cannot reach the portal. |
| 3.6 | **Failed payments.** Stripe retries for 14 days and emails the owner. Whitlock shows a warning banner, then the read-only state if payment never comes. | S | A failed test payment shows the banner, then read-only after the grace days. |
| 3.7 | **Plan limits.** Tie the AI token allowance (already counted since Phase 3) and storage to the plan. Show use in Settings. Offer an upgrade when a limit is near. | S | A firm at its storage limit gets a clear message on upload. |
| 3.8 | **Public pages.** A pricing page, a terms page and a privacy page on `askwhitlock.com`, with a "Start free trial" button that goes to signup. | M | A new visitor can go from the pricing page to a working trial. |

## Part 4: Admin and data controls

Firms have rules about how long files are kept and must be able to get all their data out.

| # | Step | Size | Done when |
|---|---|---|---|
| 4.1 | **Audit log search and export.** Filter by person, action, matter and date. Export to CSV. Keep audit events for at least 7 years, even when the person is removed. | M | An admin exports one person's actions for one month. |
| 4.2 | **Retention rules.** Per firm: delete files, threads and review tables a set number of days after their matter closes. A nightly job does it, and each deletion is audited. Admins see what is due before it runs. | L | A closed matter past its date loses its files, and the audit log lists each one. |
| 4.3 | **Legal hold.** Put a matter on hold so nothing in it can be deleted, by people or by retention rules, until the hold is lifted. | M | Deleting a file in a held matter is refused with a clear message. |
| 4.4 | **Export everything.** An owner can request a full export: all files (every version), threads, review tables and the audit log, as a zip in the bucket with a download link that lasts 24 hours. It runs as a background job. | L | The export opens and holds every file the firm uploaded. |
| 4.5 | **Close the firm's account.** An owner can delete the firm after typing its name. Data is removed after 30 days (so a mistake can be undone), then gone for good, including from the bucket. Backups age out on their own 30-day cycle. | M | After 30 days, no rows or files for the firm are left. |
| 4.6 | **Usage per person.** Settings shows AI use and uploads per member for the month, so admins can see who uses what. | S | The table matches the token count in the database. |
| 4.7 | **AI controls.** Admin switches per firm: turn off web search, EDGAR, connectors, Spaces or the Word add-in. The server enforces each one. | S | With Spaces turned off, the Spaces routes return 403. |

## Part 5: Security and trust

Before a firm signs, its IT team sends a security questionnaire. This part makes the answers true and easy to show.

| # | Step | Size | Done when |
|---|---|---|---|
| 5.1 | **Security checks in CI.** Dependency audit, secret scanning and a static code scan on every pull request. A failing check blocks the merge. | S | A test pull request with a fake leaked key is blocked. |
| 5.2 | **Content Security Policy for the whole app.** Only Whitlock's own scripts, plus Google's picker script and Office.js where needed. Report breaks to a log for a week before enforcing. | M | No report errors for a week, then enforced. |
| 5.3 | **Rate limits on costly routes.** Per person and per firm limits on chat, agent, workflow, review and import routes, on top of the monthly token cap. | S | A script sending 100 questions a minute is slowed, and other firms are not affected. |
| 5.4 | **Error tracking and uptime.** Send server errors to an error tracker (with client text and file contents removed). Add an uptime check on the app and a health route that checks the database, bucket and job queue. | M | A forced error shows in the tracker with no client text in it. An outage pages the on-call phone. |
| 5.5 | **Encryption notes.** Write down how data is protected: TLS in transit, the bucket and database disks encrypted at rest, tokens sealed with their own keys, and who at Perceptric can reach production. | S | One page in `docs/SECURITY.md`. |
| 5.6 | **Outside penetration test.** Hire a firm to test the app, the API, Spaces and the Word add-in. Fix every high and medium finding. | M (our side) | The report shows no open high or medium findings. |
| 5.7 | **Trust page and paperwork.** A public trust page with the security notes, the list of subprocessors (Anthropic, OVH, Cloudflare or OVH storage, Resend, Stripe), a data processing agreement (DPA) template, and a filled-out standard questionnaire (SIG Lite or CAIQ). | M | A firm can download the DPA and the questionnaire without asking. |
| 5.8 | **SOC 2 start.** Pick a compliance tool (Vanta or Drata), connect it to the cloud and GitHub, write the required policies, and start the 3-month watch period for a SOC 2 Type I, then Type II. | M (our side) | The tool shows all controls passing, and the audit date is booked. |

## Part 6: iManage (only when a firm needs it)

Carried over from Phase 3. Build this only once a firm that uses iManage signs up.

| # | Step | Size | Done when |
|---|---|---|---|
| 6.1 | **iManage sign-in.** OAuth with the firm's iManage Work server (cloud or on their own servers). Its address is set per firm by an admin. | M | A test account connects. |
| 6.2 | **Browse and import.** Browse workspaces and folders, and import into a Vault, like OneDrive. Keep the iManage document number and version. | M | Picked files import with their document numbers. |
| 6.3 | **Sync and matter link.** Hourly sync like the other connectors. Match an iManage workspace to a Whitlock matter by matter number. | M | A new iManage version shows up as a new version in Whitlock. |

---

## Order

1. **Part 0 (turn on the real services).** Nothing else matters until the real thing works.
2. **Part 1 (account security).** Steps 1.1 to 1.3 come first, before any outside firm signs in.
3. **Part 5 steps 5.1 to 5.5,** alongside Part 1. These are cheap and IT teams ask about them first.
4. **Part 3 (billing).** Needed before firms can buy without a call.
5. **Part 2 (SSO).** Mid-size and large firms ask for it before they sign.
6. **Part 4 (admin and data controls).**
7. **Part 5 steps 5.6 to 5.8.** These take weeks of waiting, so start them early and let them run in the background.
8. **Part 6 (iManage)** only when a firm needs it.

Total: about 7–8 weeks of building for one developer, plus waiting time for Google's review, AppSource, the pen test and SOC 2.

## Needed before starting

- **The keys from Phase 3:** `ANTHROPIC_API_KEY`, the storage bucket, Resend with a verified sending domain, the Google OAuth client and the Microsoft Entra app (Part 0).
- **Three real Word contracts** for redline tests (Part 0).
- **A Microsoft Partner Center account** for AppSource (Part 0).
- **A privacy policy and terms of service,** written or checked by a lawyer (Parts 0 and 3).
- **Test accounts:** an Okta developer account and a spare Microsoft Entra tenant (Part 2).
- **A Stripe account** with the business details filled in, and the plan prices (Part 3).
- **Choices:** the error tracker (for example Sentry), the uptime tool, the pen test firm and the SOC 2 tool (Part 5).
- **Budget:** a pen test is usually a few thousand dollars or more; SOC 2 tooling and the audit cost more (Part 5).
