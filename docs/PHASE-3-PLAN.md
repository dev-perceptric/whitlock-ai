# Phase 3 plan: ready for firms

Phase 2 (agent chat, Word, Library, workflows, sharing, sources, versions) is live.
Phase 3 has 6 parts, split into small steps. Each step can be built, tested and merged by itself.

Size: **S** = under half a day, **M** = about a day, **L** = 2–3 days.

Rules for every step:
- Every new table has `org_id`, composite foreign keys and forced Row-Level Security, like the others.
- Every new API route goes through `route()` (sign-in, firm, origin checks).
- Each step adds checks to the browser test, including "Firm B gets 404".
- The demo mode (no API key) keeps working, so the app can always be clicked through.
- Secrets (API keys, OAuth tokens) never go in the database as plain text and never show in logs.

---

## Part 0: Ready for real firms

The app works, but a few things must change before a paying firm puts client files in it.

| # | Step | Size | Done when |
|---|---|---|---|
| 0.1 | **Real AI on the server.** Put `ANTHROPIC_API_KEY` in `deploy/app.env` and redeploy. Run a smoke test: one chat, one agent question, one review table, one workflow, one draft. | S | All 5 give real answers with working citations. |
| 0.2 | **Test on real Word contracts.** Run the redline flow on 3 real contracts (NDA, lease, purchase agreement). Fix any edit that fails to match because of odd Word XML (split runs, smart quotes, fields). | M | 90% of planned edits apply, and the files open clean in Word. |
| 0.3 | **File storage in the cloud.** Move `lib/storage.ts` from local disk to S3-style storage (Cloudflare R2 or OVH Object Storage). Same keys: `org/{org}/{doc}`. Add a script that copies the files already on disk. | M | Upload, download, versions and delete work on R2. Server disk holds no client files. |
| 0.4 | **Scanned PDFs (OCR).** When a PDF has almost no text, send it to an OCR service (Reducto, or Claude reading the page images). Save the text and page numbers like any other file. | M | A scanned lease can be searched and cited by page. |
| 0.5 | **Jobs that survive a restart.** Today, background runs use `after()` and stop if the server restarts. Add a `jobs` table and a small worker loop that picks up queued and stuck jobs. Move workflow runs and review table fills onto it. | L | Restarting the server mid-run still finishes the run. |
| 0.6 | **Backups.** Nightly database dump to the bucket, kept for 30 days. Write down the steps to restore, and test them once. | S | A restore to a test database works. |
| 0.7 | **Usage limits.** Count AI tokens per firm per month. Show the count in Settings. Stop with a clear message when a firm hits its limit. | S | A firm over its limit gets the message, and others keep working. |

## Part 1: Matters and ethical walls

Law firms organize work by matter (one client case or deal). Big firms must also block some people from some matters (ethical walls).

| # | Step | Size | Done when |
|---|---|---|---|
| 1.1 | **Matters table.** `matters (org, number, name, client, status: open or closed, opened, closed)`. | S | Migration and RLS test pass. |
| 1.2 | **Link work to a matter.** Vaults, threads, workflow runs and review tables get an optional `matter_id`. A matter picker in each "new" dialog. | M | A new Vault can be filed under a matter. |
| 1.3 | **Matter page.** `/matters/[id]` shows its Vaults, threads, runs and tables, plus a Matters list with search. | M | Everything filed under a matter shows on its page. |
| 1.4 | **Matter team.** `matter_members (matter, user, role)`. Vaults in the matter can be shared with "the matter team" in one click. | M | A team member sees the matter's Vaults. Others don't. |
| 1.5 | **Ethical walls.** `walls (matter, user)` blocks a user from a matter. Check it in `vaultAccess`, in search, in every agent tool and in shared thread links. A blocked user gets 404, and each try is logged. | L | A walled user gets 404 on 15 routes, and the tries show in the audit log. |
| 1.6 | **Wall test suite.** Unit tests that try every tool and route as a walled user. Run them in CI. | M | CI fails if any route leaks a walled matter. |
| 1.7 | **Close a matter.** A closed matter's Vaults become read-only. Admins can reopen it. | S | Uploads to a closed matter are refused. |

## Part 2: Spaces (work with clients and outside lawyers)

A Space is a shared area for one matter where people outside the firm can see chosen files and ask questions.

| # | Step | Size | Done when |
|---|---|---|---|
| 2.1 | **Tables.** `spaces (org, matter, name)`, `space_guests (space, email, name, status)`, `space_items (space, kind, item)`. Guests are not firm members. | S | Migration and RLS test pass. |
| 2.2 | **Email invites.** Invite a guest by email. The link holds a one-time token that expires in 7 days. Needs an email service. | M | A guest signs in from the link. A used or old link fails. |
| 2.3 | **Guest view.** A simple page for guests: the Space's files, threads and drafts. No sidebar, no other Vaults, no Library. | M | A guest sees only what was shared. |
| 2.4 | **Share into a Space.** "Add to Space" on files, threads and drafts. Remove at any time. | S | A removed file is gone for the guest right away. |
| 2.5 | **Guest uploads.** A guest can upload files into a Space inbox. Firm members move them into a Vault. | M | A guest upload shows in the inbox, and can be filed. |
| 2.6 | **Guest questions.** Guests can ask questions over the shared files only. Their agent tools only see `space_items`. | M | A guest question never cites a file outside the Space. |
| 2.7 | **Activity and revoke.** Log every guest view, upload and question. Revoke a guest in one click. | S | A revoked guest gets 404 at once. |
| 2.8 | **Guest tests.** A guest gets 404 on every firm route and every other Space. | S | Browser test passes. |

## Part 3: Agent Builder

Describe a task in plain words, and Whitlock builds the workflow for you.

| # | Step | Size | Done when |
|---|---|---|---|
| 3.1 | **Build from a description.** Claude returns the workflow (inputs, steps, prompts) as JSON with structured output, checked against the same schema the editor uses. | M | "Check every lease for renewal dates" makes a working 3-step workflow. |
| 3.2 | **Check the result.** Every `{{name}}` in a prompt must match an input or an earlier step. Fix or flag anything that doesn't. | S | A bad name is shown before saving. |
| 3.3 | **Preview in the editor.** The new workflow opens in the editor so the user can change it before saving. | S | The user can edit and save it. |
| 3.4 | **Test run.** Run the draft workflow on one sample file and show the output, before it goes in the firm's list. | M | The test run shows its output and its steps. |
| 3.5 | **Improve a step.** "Improve this step" on any step: Claude rewrites that one prompt from the user's note. | S | The rewritten prompt replaces the old one. |
| 3.6 | **Demo builder.** Without a key, pick the closest starter workflow by keywords. | S | Browser test passes in demo mode. |

## Part 4: Connectors

Bring files in from where firms already keep them.

| # | Step | Size | Done when |
|---|---|---|---|
| 4.1 | **Connections table.** `connections (org, user, provider, account, tokens)`. Tokens are encrypted with a key kept outside the database. | S | Migration and RLS test pass. Tokens are not readable in the database. |
| 4.2 | **Google Drive.** Connect with OAuth, pick files with the Google Picker, import them into a Vault. Keep the Drive file id on the document. | L | Picked files import and can be cited. |
| 4.3 | **SharePoint and OneDrive.** Same flow through Microsoft Graph. | L | Picked files import and can be cited. |
| 4.4 | **Sync.** A scheduled job (uses 0.5) checks linked files. A changed file becomes a new version (uses Phase 2, Part 7). | M | Editing a file in Drive adds v2 in Whitlock within an hour. |
| 4.5 | **Disconnect.** Remove a connection, delete its tokens, and log it. Imported files stay. | S | After disconnect, sync stops and the tokens are gone. |
| 4.6 | **iManage.** Same flow through the iManage Work API. Build this only once a firm that uses iManage signs up. | L | Picked files import from a test iManage account. |

## Part 5: Word add-in

Use Whitlock inside Word, next to the contract.

| # | Step | Size | Done when |
|---|---|---|---|
| 5.1 | **Task pane.** An Office add-in (manifest and a page at `/word`) that opens as a side panel in Word. | M | The panel loads in Word for the web. |
| 5.2 | **Sign in.** Sign in through the Office dialog. The panel gets a short-lived token tied to the user and firm. | M | A signed-in user sees their name and firm in the panel. |
| 5.3 | **Ask mode.** Ask a question about the selected text or the whole document, with answers in the panel. Can also search a Vault. | M | A question about a selected clause gets an answer. |
| 5.4 | **Edit mode.** Reuse the redline plan from Phase 2. Apply each edit in Word with tracked changes turned on, and add the reason as a comment. | L | Edits show as tracked changes the user can accept or reject. |
| 5.5 | **Insert and prompts.** Insert a draft at the cursor. Use Library prompts from the panel. | S | A Library prompt runs from the panel. |
| 5.6 | **Ship it.** Test on Word for web, Windows and Mac. Sideload for pilot firms first, then list it on Microsoft AppSource. | M | Works on all 3. The AppSource listing is sent in. |

---

## Order

1. **Part 0 (ready for real firms).** Nothing else matters if real files can't go in safely.
2. **Part 1 (matters and walls).** Firms ask about this before they sign.
3. **Part 2 (Spaces)** and **Part 3 (Agent Builder).**
4. **Part 4 (connectors).**
5. **Part 5 (Word add-in).**

Total: about 6–7 weeks for one developer.

## Needed before starting

- **The Anthropic API key on the server**, in `deploy/app.env` as `ANTHROPIC_API_KEY` (Part 0).
- **Three real Word contracts** to test redlines (Part 0).
- **A storage bucket** (Cloudflare R2 or OVH Object Storage) and its keys (Part 0).
- **An OCR choice:** Reducto, or Claude reading page images (Part 0).
- **An email service** for invite links, such as Resend (Part 2).
- **A Google Cloud OAuth client** for Drive (Part 4).
- **A Microsoft Entra app registration** for SharePoint and OneDrive (Part 4).
- **A Microsoft Partner Center account** to list the Word add-in (Part 5).
- **iManage API access**, only when a firm needs it (Part 4).
