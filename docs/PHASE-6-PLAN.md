# Phase 6 plan: the tool that knows the firm

Phase 5 (playbooks, review tables for teams, case law, plan mode, Vaults at deal size and onboarding) is live.
Phase 6 closes the next gaps with Harvey and Spellbook. Whitlock learns how each firm and lawyer works, reviews a contract in one click, watches signed contracts after closing, and reaches the places lawyers keep their work: email, iManage, NetDocuments and the long tail of other apps.
It has 10 parts, split into small steps. Each step can be built, tested and merged by itself.

## Status

- **Built:** Parts 1 to 9, step 0.2 (bucket CORS check) and step 10.3 (a firm's own Anthropic key and zero retention).
- **Waiting on a decision:** step 0.3 (leakproof search index), step 9.1 (state statute source), Nango hosting, and paid PACER downloads (7.4).
- **Outside the code:** step 0.1 (keys in `deploy/app.env`), 10.1 (SOC 2 through Vanta or Drata), 10.2 (EU server, when the first EU firm asks), and the iManage and NetDocuments partner checks in docs/DMS.md.

Size: **S** = under half a day, **M** = about a day, **L** = 2–3 days.

Rules for every step (same as Phase 5):
- Every new table has `org_id`, composite foreign keys and forced Row-Level Security. Global tables go on the list in `tests/isolation.test.ts`.
- Every new API route goes through `route()`, `guestRoute()` or `wordRoute()`. AI routes go on the rate-limit list in `lib/costly.ts`.
- Each step adds checks to the browser test, including "Firm B gets 404" and "a walled lawyer cannot see it".
- The demo mode (no API key) keeps working.
- Legal hold, retention and the firm export cover every new table that holds client data.
- Every new feature that costs AI tokens counts toward the firm's monthly allowance.
- New outside services are off until their key is set, and Settings says what is missing.

---

## Part 0: Carried over

| # | Step | Size | Done when |
|---|---|---|---|
| 0.1 | **Keys on the server.** `ANTHROPIC_API_KEY`, `VOYAGE_API_KEY`, `COURTLISTENER_TOKEN`, `GOVINFO_API_KEY`, Stripe and Resend in `deploy/app.env`. | S | Settings shows each service on. The "Demo mode" note is gone. |
| 0.2 | **S3 uploads from the browser.** If file storage moves to S3: a bucket CORS rule that allows `PUT` from `APP_URL`, and a check on the health page that says when it is missing. | S | A 1 GB zip uploads to S3 from the live app. |
| 0.3 | **Word search on big Vaults.** Today the firm-isolation rules stop Postgres from using the full-text index, so a search reads every passage in the Vault (77 ms for 100,000 passages on a fast machine, 3 seconds on a slow one). Fix: mark the text-match function `ts_match_vq` as leakproof with one superuser command in `deploy.sh`. This needs a decision first (see the end of this plan). Then add a test that checks the index is used. | S | A search over 1 million passages answers in under 300 ms on the live server. |

## Part 1: Firm profile and memory

Harvey's Memory and Spellbook's preference learning: Whitlock remembers who the firm is and how each lawyer likes things done, and uses it in chat, reviews, drafts and Word.

| # | Step | Size | Done when |
|---|---|---|---|
| 1.1 | **Firm profile.** In Settings: practice areas, jurisdictions, the side the firm usually takes (buyer or seller, landlord or tenant, employer or employee), industries, house style (US or UK spelling, defined-term style, tone). Admins edit it. Added to every AI prompt in a short block. | M | With "tenant side" set, a lease review flags landlord-friendly terms without being asked. |
| 1.2 | **Per-matter side.** A matter can say which party the firm acts for. It overrides the firm default for every thread, review table and playbook check in that matter. | S | The same NDA reviewed in two matters (discloser, then recipient) gets opposite risk notes. |
| 1.3 | **Personal memory.** Whitlock saves short notes about a lawyer's preferences ("prefers bullet summaries", "always cite section numbers") when the lawyer says so or accepts a suggestion. A **Memory** page lists every note with edit and delete. Off with one switch, per person and per firm. Notes never cross firms or walls. | M | A preference set in chat shows up in the next draft and in Word. Deleting it stops it. |
| 1.4 | **Learning from review choices.** When a lawyer accepts or rejects a suggested edit in a playbook check, the choice is counted per rule. Rules the firm always accepts rise to the top. Rules it always rejects get a "usually ignored" tag and a prompt to change the playbook. | M | After 10 rejections of one rule, the playbook page suggests a change to that rule. |
| 1.5 | **Standard documents.** Mark files in the Library as the firm's standard forms (NDA, MSA, engagement letter). Reviews compare the other side's paper against the firm's form, clause by clause. | M | A counterparty NDA shows each clause next to the firm's standard wording. |

## Part 2: One-click full review

Spellbook's "complete review": standards, risk and proofread in one pass, on the web and in Word.

| # | Step | Size | Done when |
|---|---|---|---|
| 2.1 | **Proofread.** Finds undefined or unused defined terms, broken cross-references ("Section 9.3" that does not exist), number mismatches ("ten (12) days"), inconsistent party names, missing exhibits and numbering gaps. Mostly plain code, with the AI only for the hard cases. | M | A test contract with 8 planted errors gets all 8 flagged with their location. |
| 2.2 | **Full review in one click.** One button runs the playbook check (the firm's playbook for this contract type, picked by document type), a risk review from the firm's side, and the proofread. Results come back in one list, sorted by importance, each with a quote and a suggested edit. | L | One click on a 30-page MSA gives one list with all three kinds of issue in under 2 minutes. |
| 2.3 | **Full review in Word.** The add-in gets a **Review** button that runs 2.2 on the open document. Each issue links to its place in the document. Apply edits as tracked changes one at a time or all at once, without rewriting the rest of the clause. | M | Works in Word for the web, Windows and Mac. Tracked changes touch only the words that change. |
| 2.4 | **Issues list export.** Export the review as a Word issues list (clause, issue, our position, proposed wording) for the client or the other side. | S | The export opens clean in Word with the firm's name in the header. |

## Part 3: Contract tracking after signing

Spellbook's Radar: watch signed agreements and warn before something is missed.

| # | Step | Size | Done when |
|---|---|---|---|
| 3.1 | **Key dates and obligations.** Mark a Vault (or a folder) as "signed contracts". Whitlock pulls out the start date, end date, renewal terms, notice periods, payment dates and obligations for each side, with the quote for each. A person can fix any value. | L | 20 signed contracts give a table of dates, each linked to its quote. Fixed values stay fixed on re-read. |
| 3.2 | **Dates page and calendar.** A page per firm and per matter lists what is coming up: "notice to stop auto-renewal due in 30 days". Calendar export (iCal link) per person. | M | The iCal link shows the dates in Outlook and Google Calendar. |
| 3.3 | **Alerts.** In-app and email alerts at set times before each date (for example 90, 30 and 7 days), to the people on the matter. Each alert can be marked done or snoozed. Uses the job queue and the existing notices. | M | A test contract with a renewal date 30 days away sends one alert, once. |
| 3.4 | **Regulation watch.** Firms pick topics or rules (for example "CFR Title 16" or "GDPR"). A daily job checks the Federal Register API and EUR-Lex for new rules. When one matches, Whitlock lists which signed contracts it may affect, with a short reason. | L | A new Federal Register rule on a watched topic creates one alert listing the affected contracts. |

## Part 4: Connectors through Nango

One way to add many apps without building each sign-in. Nango handles the sign-in pop-up, keeps tokens fresh, and passes Whitlock's API calls through. Whitlock keeps doing its own imports and syncs on its job queue.

| # | Step | Size | Done when |
|---|---|---|---|
| 4.1 | **Nango set-up.** Either Nango Cloud or Nango self-hosted on the OVH server (decision at the end of this plan). New settings `NANGO_URL`, `NANGO_SECRET_KEY` and `NANGO_WEBHOOK_KEY`. Health page shows Nango up or down. | S | The health page shows Nango connected on the live server. |
| 4.2 | **Connect pop-up.** Settings → Connections lists the apps the firm allows. **Connect** asks the server for a short-lived Nango session tagged with the person and the firm, then opens Nango's pop-up. On success the server checks the connection with Nango and saves it to a `nango_connections` table (firm, person, app, Nango connection id). **Reconnect** and **Remove** on each row. | M | A person connects Dropbox in under 30 seconds. Firm B cannot use or see the connection id. |
| 4.3 | **Signed messages from Nango.** (Cloud only.) A webhook route checks the `X-Nango-Hmac-Sha256` signature, then records new, refreshed and deleted connections. A connection whose sign-in broke shows **Reconnect** and sends the person a notice. | S | A forged webhook gets 401. A revoked connection shows Reconnect within a minute. |
| 4.4 | **File apps: Box, Dropbox and OneDrive personal.** Browse, pick and import into a Vault, then hourly sync of new versions, using the same import code as Google Drive. All calls go through Nango's proxy. | L | A real Box and Dropbox file import and sync a new version. |
| 4.5 | **Admin controls.** Firm owners pick which apps are allowed. Every connect, import and remove is in the audit log. Firm closure and member removal delete their Nango connections. | S | A removed member's connections are gone from Nango too. |
| 4.6 | **Apps as AI tools.** For apps with search APIs (Notion, Confluence, Slack), the agent can search them as a source, the same way it searches case law today, only for people who connected them. | M | "What did the client say in Slack about the closing date?" answers with a link to the message. |

## Part 5: iManage and NetDocuments

The document systems big firms run on. Built directly against their APIs, because both need a partner approval and Nango may not cover them.

| # | Step | Size | Done when |
|---|---|---|---|
| 5.1 | **iManage Work sign-in and browse.** OAuth with iManage Cloud. Browse workspaces and folders by matter. | M | A test iManage workspace lists its folders in Whitlock. |
| 5.2 | **iManage import and sync.** Import keeps the iManage document number and version. A new iManage version shows up as a new Whitlock version. Workspaces link to Whitlock matters, so ethical walls carry over. | L | Saving a new version in iManage shows it in Whitlock within the hour, under the same matter. |
| 5.3 | **Save back to iManage.** Drafts and redlines from Whitlock and the Word add-in save to iManage as a new version, with the right profile fields. | M | A redline from the Word add-in lands in iManage as version 2. |
| 5.4 | **NetDocuments.** Same as 5.1 to 5.3 for NetDocuments cabinets and workspaces. | L | Same checks as iManage. |

## Part 6: Outlook add-in

Lawyers live in email. Harvey has agents in Outlook.

| # | Step | Size | Done when |
|---|---|---|---|
| 6.1 | **Add-in shell.** An Outlook add-in that signs in the same way as the Word add-in, with a side panel for the open email. | M | Loads in Outlook on the web, Windows and Mac. |
| 6.2 | **Save to a Vault.** One click saves the email and its attachments to a Vault or matter, using the email reading from Phase 5 (attachments linked to the email). | S | An email with 3 attachments lands in the Vault as 4 linked files. |
| 6.3 | **Ask about this email.** Chat in the panel about the open email thread and its attachments, with the matter's Vault as a source. Draft a reply that opens in Outlook's reply window. | M | "Summarize the open points and draft a reply" gives a reply draft with the points cited. |
| 6.4 | **Review an attachment.** Run the full review (Part 2) on an attached contract right from the email, and attach the issues list to a reply. | S | A contract attached to an email gets a full review without leaving Outlook. |
| 6.5 | **Inbox triage.** (Microsoft 365 sign-in from Phase 3.) A daily list of emails that need a lawyer's action, grouped by matter, with deadlines pulled out and added to the dates page (Part 3). | L | Out of 50 test emails, the 5 with deadlines are listed with their dates. |

## Part 7: Litigation facts

Harvey's Fact Graph and docket sync, for litigation firms.

| # | Step | Size | Done when |
|---|---|---|---|
| 7.1 | **Facts table.** From a Vault, pull out people, organizations, dates and events, each with the quote and file. Merge the same person under different names ("J. Smith", "John Smith"). People can edit and add facts. | L | 50 case documents give a facts table where every row links to its quote. |
| 7.2 | **Chronology.** A timeline view of the facts, filtered by person or issue. Export as a Word chronology with citations. | M | The export opens in Word with one row per event and a citation for each. |
| 7.3 | **Who knew what, when.** Ask questions against the facts ("when did the CFO first learn of the defect?"). Answers cite the facts and their source files. | M | The answer cites the earliest document and says how sure it is. |
| 7.4 | **Docket sync.** Link a matter to a federal case through CourtListener's RECAP dockets (free). New docket entries and their free documents import to the matter's Vault, and the people on the matter get a notice. PACER downloads (paid per page) come later, only if a firm asks. | M | A test docket adds a new filing to the Vault within a day. |

## Part 8: Drafting sets

Spellbook's multi-document drafting and closing checklist.

| # | Step | Size | Done when |
|---|---|---|---|
| 8.1 | **Clause library.** Save clauses from the firm's documents with a name, a type and notes on when to use them. Search them in chat and in Word, and insert one at the cursor. | M | A saved clause inserts into Word with the firm's defined terms. |
| 8.2 | **Closing checklist.** From a purchase agreement, build the closing checklist: every document, signature, consent, filing and condition, with who is responsible and the section that requires it. Edit it as a review table and track status. | M | A test purchase agreement gives a checklist with every condition linked to its section. |
| 8.3 | **Draft a document set.** From a term sheet and the firm's standard forms (1.5), draft the main agreement plus the ancillary documents (disclosure schedules, officer's certificate, board consent) as one set, with defined terms that match across them. | L | A term sheet gives 4 Word drafts whose defined terms and party names all match. |

## Part 9: Wider research and market comparison

| # | Step | Size | Done when |
|---|---|---|---|
| 9.1 | **State statutes.** A source for state codes (needs a licensed or public data source, see the end of this plan). Same search and read tools as the US Code. | M | A question on a California statute cites the section with a working link. |
| 9.2 | **Compare to market (public contracts).** Companies file their material contracts with the SEC (EDGAR exhibit 10). Index a set of them by contract type and clause. A review can show how a clause compares: "your cap on liability is 1x fees; 70% of 400 public MSAs use 1x to 2x". | L | A liability cap in a test MSA gets a comparison with links to 3 public examples. |
| 9.3 | **Compare to the firm's own deals.** The same comparison against the firm's past signed contracts in its Vaults, only inside the firm. | M | The comparison shows the firm's own range next to the public range. |
| 9.4 | **Translation.** Translate a document or a thread into another language, keeping the layout of Word files. Answers can cite a foreign-language source and show its translation. | M | A French contract translates to English in Word with headings and numbering kept. |

## Part 10: Trust for big firms

Mostly outside the code, but big firms ask about it before they buy.

| # | Step | Size | Done when |
|---|---|---|---|
| 10.1 | **SOC 2 Type II.** Sign up with a compliance tool (Vanta or Drata), connect GitHub and the server, fix what it finds, then the audit window (usually 3 to 6 months). | M (our side) | The report is ready to send under NDA. |
| 10.2 | **EU hosting.** A second deployment in an OVH EU data center with its own database and storage. Firms pick the region at sign-up. Nothing crosses regions. | L | An EU firm's files and database rows exist only on the EU server. |
| 10.3 | **Bring your own AI key and zero retention.** Firms can use their own Anthropic key, or a zero-data-retention setup, shown on the trust page. | M | A firm with its own key is billed by Anthropic directly, and Whitlock's usage page says so. |

---

## Order

1. **Part 0 (carried over).** Keys first, so every new feature can be tested with real Claude.
2. **Part 1 (firm profile and memory).** Every later part uses it.
3. **Part 2 (one-click full review).** The feature small and mid-size firms compare first, and it builds on playbooks.
4. **Part 3 (contract tracking).** Gives firms a reason to open Whitlock after a deal closes.
5. **Part 4 (Nango connectors).** Many apps at once, once the hosting choice is made.
6. **Part 6 (Outlook add-in).** Daily use, and it reuses the Word add-in sign-in.
7. **Part 8 (drafting sets).** Builds on the firm's standard forms from Part 1.
8. **Part 7 (litigation facts).** Opens litigation firms further.
9. **Part 5 (iManage and NetDocuments).** Start the partner applications now, since approval takes weeks. Build when approved, or sooner if a big firm signs.
10. **Part 9 (research and market).** State statutes when a source is picked. Market comparison last, because it needs the most data.
11. **Part 10 (trust).** Start SOC 2 early, because the audit window is months long. EU hosting when the first EU firm asks.

## Decisions needed before starting

- **Nango Cloud or self-hosted (Part 4).** Self-hosted is free and keeps data on the OVH server, but Nango calls it a hobby option and it has no signed messages (webhooks) or managed sign-in apps. Cloud costs $50 a month plus about $0.29 per connection a month, and adds webhooks and faster new apps.
- **Search index fix (step 0.3).** Marking `ts_match_vq` as leakproof lets Postgres use the word index under the firm-isolation rules. It is one superuser command, but it changes how Postgres treats that function for every table. The other path is to leave it and accept slower search on Vaults over about 500,000 passages.
- **State statute source (step 9.1).** Public state code sites have mixed terms of use. A licensed data feed costs money. Pick one before building.
- **PACER (step 7.4).** CourtListener's free RECAP dockets come first. Direct PACER downloads cost per page and need a firm's PACER account.

## Needed before starting

- **The Part 0 keys on the server.**
- **iManage and NetDocuments partner applications.** Both need a developer or partner agreement and a test environment. Apply now.
- **A Microsoft 365 developer tenant** for the Outlook add-in (the one from the Word add-in works).
- **20 real signed contracts with known dates** to test contract tracking (Part 3), with client names removed.
- **A real purchase agreement and term sheet** to test the closing checklist and drafting sets (Part 8).
- **A compliance tool account** (Vanta or Drata) for SOC 2.
