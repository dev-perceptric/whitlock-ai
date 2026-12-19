# Phase 5 plan: the tool lawyers use every day

Phase 4 (account security, SSO, billing, admin controls, security and trust) is live.
Phase 5 closes the biggest gaps with Harvey for daily legal work: playbooks, teamwork on review tables, case law, big multi-step tasks, and Vaults that hold a whole deal or case.
It has 7 parts, split into small steps. Each step can be built, tested and merged by itself.

Size: **S** = under half a day, **M** = about a day, **L** = 2–3 days.

Rules for every step (same as Phase 4):
- Every new table has `org_id`, composite foreign keys and forced Row-Level Security. Global tables go on the list in `tests/isolation.test.ts`.
- Every new API route goes through `route()`, `guestRoute()` or `wordRoute()`. AI routes go on the rate-limit list in `lib/costly.ts`.
- Each step adds checks to the browser test, including "Firm B gets 404" and "a walled lawyer cannot see it".
- The demo mode (no API key) keeps working.
- Legal hold, retention and the firm export cover every new table that holds client data.
- Every new feature that costs AI tokens counts toward the firm's monthly allowance.

---

## Part 0: Finish going live (carried over)

Phase 4's Part 0 and go-live list. Nothing in Phase 5 is worth much until real firms can sign up and pay.

| # | Step | Size | Done when |
|---|---|---|---|
| 0.1 | **Keys on the server.** `ANTHROPIC_API_KEY`, the `S3_*` storage settings, the Stripe keys and price IDs, `CONNECTOR_KEY` and `SENTRY_DSN` in `deploy/app.env`. Resend comes later. | S | Settings shows Claude connected, cloud storage and billing on. |
| 0.2 | **Smoke test with real Claude.** One chat, agent question, review table, workflow, draft, OCR scan and Agent Builder run on the live app. | S | All give real answers with working citations. |
| 0.3 | **Real Word contracts, Google and Microsoft.** Phase 4 steps 0.3 to 0.5. | M | Redlines apply on 3 real contracts. A real Drive and SharePoint file sync. |
| 0.4 | **Go-live list.** Real prices, lawyer review of the terms, privacy policy and DPA, uptime monitor, required checks on `main`, `CSP_ENFORCE=on` after a clean week. | S (our side) | Each item is checked off in `docs/OPERATIONS.md`. |

## Part 1: Playbooks

A playbook is a firm's standard position on each clause ("we accept a 2-year non-compete, never more than 3"). Harvey's Word add-in reviews a contract against one. This is the feature firms ask for most after chat.

| # | Step | Size | Done when |
|---|---|---|---|
| 1.1 | **Playbook editor.** In the Library: a playbook has a name, a contract type and a list of rules. Each rule has a clause name, the preferred position, fallback positions, what is never OK, and sample wording. Shared across the firm, edited by admins and the people they pick. | M | A firm makes an NDA playbook with 10 rules. Firm B can't see it. |
| 1.2 | **Build a playbook from examples.** Upload 3 to 10 signed contracts of one type. Whitlock drafts the rules from what the firm usually agreed to. A person reviews each rule before saving. | M | A draft playbook from 5 NDAs has the right positions with links to the source contracts. |
| 1.3 | **Review a contract against a playbook (web).** Pick a file and a playbook. Each rule gets a result: meets, fallback, fails or missing, with the quote and a reason. One click turns failing rules into tracked changes, using the redline code from Phase 2. | L | A test NDA with 3 planted problems gets all 3 flagged and fixed as tracked changes that open clean in Word. |
| 1.4 | **Playbook review in Word.** The add-in gets a Playbook tab. Results show in the side panel. Apply suggested edits one at a time or all at once. | M | Works in Word for the web, Windows and Mac. |
| 1.5 | **Playbook workflow and review table.** Run one playbook across many files as a review table: one row per contract, one column per rule. | M | 20 NDAs give a table with a result in every cell and links to the quotes. |

## Part 2: Review tables for teams

Review tables today belong to one person's work. On real deals, several associates split the files and a partner checks the result.

| # | Step | Size | Done when |
|---|---|---|---|
| 2.1 | **Assign rows.** Assign rows to people. Each person sees "Assigned to me" and a count on the sidebar. | S | Assigned rows show for the right person only. |
| 2.2 | **Comments on cells.** Comment on a cell, @-mention a colleague, and mark a comment as resolved. Mentions send an in-app notice (and an email once Resend is on). | M | A mention shows up for the right person. Comments are in the audit log and the firm export. |
| 2.3 | **Edit a cell by hand.** Override the AI answer. The cell shows who changed it and keeps the AI answer in its history. | S | An edited cell keeps both values. CSV and Excel export use the edited value. |
| 2.4 | **Chat about the table.** Ask questions across the whole table ("which leases have a change-of-control clause over $1M?"). Answers cite cells, and clicking a citation scrolls to the cell. | M | Answers name the right rows with working cell links. |
| 2.5 | **Progress view.** A bar for verified, flagged and open rows, by person. Partners can filter to flagged rows. | S | The counts match the table. |

## Part 3: Case law and public law sources

Harvey pulls in LexisNexis, which costs a lot. Free public sources cover a large part of what small and mid-size firms need.

| # | Step | Size | Done when |
|---|---|---|---|
| 3.1 | **US case law (CourtListener).** Search CourtListener's free API for opinions. Chat can cite cases with court, date and a link. A switch in Settings like EDGAR. | M | A question about a known rule cites real cases with working links. |
| 3.2 | **Citation check.** For any draft or uploaded brief, list every case it cites and check that each one exists and says what the text claims. Flag the ones that don't. | M | A brief with 2 fake cases gets both flagged. |
| 3.3 | **EU law (EUR-Lex).** Search EU laws and court rulings through EUR-Lex's public search service. | M | A GDPR question cites the right articles with links. |
| 3.4 | **Statutes and rules.** US Code and the Code of Federal Regulations through the free govinfo API. | M | A question cites the right section with a link. |
| 3.5 | **Source picker.** The prompt box gets one source menu: Vaults, web, EDGAR, case law, EU law, statutes. The firm's switches decide which ones show. | S | Turned-off sources don't show and the API refuses them. |

## Part 4: Plan mode for big tasks

Some tasks take many steps: "go through this data room and write a due diligence memo". Harvey shows a plan first and keeps notes in a side panel while it works.

| # | Step | Size | Done when |
|---|---|---|---|
| 4.1 | **Plan first.** For a big task, Assistant writes a numbered plan (files to read, tables to build, sections to write). The person edits or approves it before anything runs. | M | No tool runs before approval. Edits to the plan change what runs. |
| 4.2 | **Long runs as jobs.** The approved plan runs as a background job with a live step list. Closing the tab doesn't stop it. Stop and resume buttons. Email when done (once Resend is on). | L | A 30-file task finishes with the tab closed, and the result is in History. |
| 4.3 | **Context panel.** A right-side panel during the run: files read, facts found, open questions, and a running cost against the firm's allowance. | M | The panel matches the steps, and the cost matches `ai_usage`. |
| 4.4 | **Due diligence memo workflow.** The first built-in plan-mode workflow: read a data room Vault, build a review table, write a memo in Word with citations to the table and files. | M | A 30-file test data room gives a memo where each claim links to a source. |
| 4.5 | **Fast and Standard.** A switch in the prompt box. Fast uses lower effort for quick answers. Standard is today's setting. | S | Fast answers come back faster and cost less on the same question. |

## Part 5: Vaults at deal size

Harvey's Vault holds up to 100,000 files. Whitlock uploads 20 files at a time with a 25 MB limit.

| # | Step | Size | Done when |
|---|---|---|---|
| 5.1 | **Big uploads.** Upload a whole folder or a zip file. Files go straight to storage with presigned links, in the background, with a progress list and retry for failures. Limit raised to 200 MB a file. | L | A 2,000-file zip of 5 GB uploads with the tab open, and failed files can be retried. |
| 5.2 | **Faster processing.** Parse, OCR and index many files in parallel, with a queue per firm so one big upload doesn't block other firms. | M | 2,000 files finish in under an hour, and another firm's single upload isn't held up. |
| 5.3 | **Search at scale.** Move Vault search to Postgres full-text plus vector search (pgvector) on chunks, with filters for folder, file type and date. | L | Search over 100,000 test chunks answers in under a second. Answers still cite the right pages. |
| 5.4 | **Duplicates and email files.** Find exact and near duplicates on upload. Read `.eml` and `.msg` emails with their attachments. | M | A zip of emails imports with the attachments linked to each email. |
| 5.5 | **History filters.** Filter past threads by matter, date, Vault and number of files, like Harvey. | S | Each filter returns the right threads. |

## Part 6: Onboarding for self-serve firms

Phase 4 made signup and payment self-serve. This part makes the first 10 minutes work without a sales call.

| # | Step | Size | Done when |
|---|---|---|---|
| 6.1 | **Sample Vault.** New firms get a sample Vault of public contracts (from EDGAR) with a finished review table and a chat that shows citations. It can be deleted in one click. | S | A new trial firm sees the sample right away. |
| 6.2 | **First-run checklist.** Upload a file, ask a question, run a workflow, invite a colleague, connect Drive or SharePoint. Ticks off as it's done. Hidden once finished. | S | Each item ticks off when done. |
| 6.3 | **Trial emails.** Day 1, day 7 and 2 days before the trial ends, based on what the firm has and hasn't tried (once Resend is on). | S | The emails go out on the right days with the right content. |
| 6.4 | **Product numbers for us.** An internal page with signups, trial-to-paid rate, weekly active people and which features get used. Counts only, no client text. | M | The numbers match the database. |

## Part 7: Box and iManage (only when a firm needs it)

Carried over from Phase 4. Box uses the same connector code as Google Drive and OneDrive. Build each only once a firm that uses it signs up.

| # | Step | Size | Done when |
|---|---|---|---|
| 7.1 | **Box.** Sign in with Box, browse, import and hourly sync, like Drive. | M | A real Box file imports and syncs a new version. |
| 7.2 | **iManage.** Phase 4 steps 6.1 to 6.3: sign-in, browse and import with document numbers, sync and matter link. | L | A new iManage version shows up as a new version in Whitlock. |

---

## Order

1. **Part 0 (finish going live).** Real firms first.
2. **Part 1 (playbooks).** The biggest gap with Harvey and the easiest to sell.
3. **Part 2 (review tables for teams).** Small steps, and deal teams need it right away.
4. **Part 6 (onboarding).** Cheap, and it turns trials into paid firms.
5. **Part 3 (case law).** Opens litigation firms as buyers.
6. **Part 4 (plan mode).** Needs Part 5's background uploads for the biggest data rooms, but works on today's Vaults.
7. **Part 5 (Vaults at deal size).** Before the first firm with a large data room.
8. **Part 7 (Box and iManage)** only when a firm needs it.

## Needed before starting

- **The Part 0 keys on the server.** Without `ANTHROPIC_API_KEY`, playbooks, plan mode and case law can only be tested with the fake AI.
- **3 to 10 signed NDAs or other contracts** with a firm's usual positions, to build and test the first playbook (Part 1).
- **A CourtListener API token** (free) for Part 3. It goes on the server, not in chat.
- **Nothing for pgvector.** Production runs its own Postgres in Docker, so Part 5 swaps `postgres:16-alpine` for the `pgvector/pgvector:pg16` image. Take a backup first.
