# Phase 2 plan: deeper features

Phase 1 (the new UI) is live. Phase 2 has 7 parts, split into small steps.
Each step can be built, tested and merged by itself.

Size: **S** = under half a day, **M** = about a day, **L** = 2–3 days.

Rules for every step:
- Every new table has `org_id`, composite foreign keys and forced Row-Level Security, like the others.
- Every new API route goes through `route()` (sign-in, firm, origin checks).
- Each step adds checks to the browser test, including "Firm B gets 404".
- The demo mode (no API key) keeps working, so the app can always be clicked through.

---

## Part 1: Agent chat

Chat that searches, reads and compares files in a Vault on its own, and shows each step.

| # | Step | Size | Done when |
|---|---|---|---|
| 1.1 | **Tool set in code.** Write the tools Claude can call: `search_vault(query)`, `list_files(folder?)`, `read_file(file, pages?)`, `read_review_table(table)`. Each one runs inside `withOrg`, so it only sees the user's firm and Vault. | M | Unit tests: each tool returns the right rows and never another firm's. |
| 1.2 | **Agent loop.** Stream a reply, run any tools Claude asks for, send the results back, repeat. Stop after 15 tool calls. Check for `refusal` and `max_tokens`. Check each tool input against its schema before running it. | M | A test question needs 2+ tool calls and gets a cited answer. |
| 1.3 | **Steps in the thread.** Send a `step` event for each tool call ("Searched: change of control", "Read nda.pdf, pages 1–4"). Show them in the thread and in the Progress panel. Save the steps with the message so they show again after a reload. | S | Steps show live and after a reload. |
| 1.4 | **Citations from tools.** Number every passage a tool returns, so `[3]` still opens the file with the quote highlighted. | S | Clicking a citation highlights the quote. |
| 1.5 | **Pick the mode.** A small Vault and a simple question still use today's one-shot answer (faster, cheaper). A Vault with many files or a "compare / list all / which files" question uses the agent. | S | Both paths are tested. |
| 1.6 | **Demo agent.** Without a key, fake 2 tool steps using keyword search, so the UI can be tested. | S | Browser test passes in demo mode. |

## Part 2: Word drafts and tracked changes

| # | Step | Size | Done when |
|---|---|---|---|
| 2.1 | **Markdown to Word.** Turn a draft (headings, numbered lists, tables, bold) into a `.docx` with the `docx` library (MIT license). | M | The downloaded file opens in Word and Google Docs and looks right. |
| 2.2 | **Draft panel.** In Draft mode, the answer opens in a side panel that looks like a page, with Download Word and Copy. | M | A draft shows in the panel and downloads. |
| 2.3 | **Save to Vault.** A "Save to Vault" button stores the Word file as a new Vault document, so it can be searched and cited. | S | The saved draft shows in the Vault with its type. |
| 2.4 | **Edit plan.** For an uploaded Word file, Claude returns a list of edits: `{find, replace, reason}`. Each `find` must match the file's text exactly. Edits that don't match are shown and skipped. | M | Test file: 5 edits asked, 5 matched. |
| 2.5 | **Tracked changes.** Write the edits into the file's XML as Word revisions (`w:del` and `w:ins`) with author "Whitlock", and add each reason as a comment. | L | Word shows each change as a tracked change you can accept or reject. |
| 2.6 | **Review screen.** Before download, list the edits with Accept/Reject for each one. Only accepted edits go into the file. | M | Rejected edits are left out of the file. |

## Part 3: A Library you can save to

| # | Step | Size | Done when |
|---|---|---|---|
| 3.1 | **Tables.** `saved_prompts` and `column_sets` (firm-wide, with an author). Move today's 5 built-in column sets into the database for new firms. | S | Migration and RLS test pass. |
| 3.2 | **Save a prompt.** A "Save prompt" button on any sent message and a "+ New prompt" button in the Library. | S | A saved prompt shows in the Library. |
| 3.3 | **Use a prompt.** In the message box, typing `/` opens a prompt picker. Clicking a prompt in the Library starts a thread with it. | M | The prompt fills the box. |
| 3.4 | **Save a column set.** "Save columns as a set" on a review table. Column sets you save show in Add column. | S | A saved set can be added to a new table. |
| 3.5 | **Edit and delete** in the Library, with the author and the date shown. | S | Members can only delete their own items. Admins can delete any. |

## Part 4: Workflow gallery

| # | Step | Size | Done when |
|---|---|---|---|
| 4.1 | **Practice area field** on workflows (Corporate, Litigation, Real estate, Employment, PI, General) and filter chips on the Workflows page. | S | Filters work. |
| 4.2 | **20 starter workflows.** Write and test 16 more, grouped by practice area. Examples: purchase agreement summary, change-of-control check, chronology from documents, discovery request responses, lease renewal deadlines, employment agreement check, demand letter, client update email. | M | Each one runs in demo mode and on one real file. |
| 4.3 | **Input types.** A step can ask for a file, several files, a Vault or a short text answer before running. | M | A 2-file "compare" workflow runs. |
| 4.4 | **Plan before running.** Show the steps and inputs, with an estimated time, before the user clicks Run. | S | The plan screen shows. |
| 4.5 | **Run in the background.** Runs keep going if the page is closed. The run page refreshes until the run is done. Add Retry for failed runs. | M | Closing the tab mid-run still finishes the run. |
| 4.6 | **Output to Word.** Download any run's output as a Word file (uses 2.1). | S | Download works. |

## Part 5: Sharing

Today every member of a firm sees every Vault. This part adds access control inside a firm.

| # | Step | Size | Done when |
|---|---|---|---|
| 5.1 | **Tables.** `vaults.visibility` (`firm` or `private`) and `vault_members (vault, user, role: view or edit)`. Existing Vaults stay `firm`, so nothing changes for current users. New Vaults are `private`. | S | Migration and RLS test pass. |
| 5.2 | **One access check.** `canSeeVault(user, vault)` and `canEditVault(...)`, used by every Vault page, API, search, chat source and workflow file list. | M | A test user without access gets 404 on 15 routes. |
| 5.3 | **Share dialog.** A Share button on a Vault: add people from the firm as view or edit, switch "Everyone at the firm", remove access. | M | A member added as view can read but not upload. |
| 5.4 | **Share a thread.** A read-only link for people in the same firm, which also needs access to the thread's Vault. | S | A firm member opens the link. Another firm gets 404. |
| 5.5 | **Audit.** Log every share, unshare and visibility change. | S | Shows in the audit log. |

## Part 6: Outside sources

| # | Step | Size | Done when |
|---|---|---|---|
| 6.1 | **Web search.** Add Claude's web search tool to agent chat. Show web sources with their links in the Sources panel. A firm setting can turn it off. | S | A question about recent news cites web pages. |
| 6.2 | **SEC EDGAR tool.** `search_filings(company, form type)` and `read_filing(url)` using SEC's free API, with SEC's rate limit (10 requests a second) and a generic app name in the User-Agent header. | M | "Summarize the risk factors in Apple's latest 10-K" gets a cited answer. |
| 6.3 | **Source picker.** A "Sources" button in the message box: Vault, Web, EDGAR. The thread's Properties panel shows which were on. | S | Turning a source off stops its tool from being used. |
| 6.4 | **Save to Vault.** Save a filing into a Vault as a document. | S | The filing shows in the Vault and can be cited. |

## Part 7: File versions

| # | Step | Size | Done when |
|---|---|---|---|
| 7.1 | **Table.** `document_versions (document, version number, storage key, size, uploaded by, date)`. The current version stays in `documents`. Older ones move to the new table. | S | Migration and RLS test pass. |
| 7.2 | **Upload a new version** from a file's menu. Re-read the text and the search chunks. Mark review table cells for that file as out of date. | M | Old cells show "Out of date — rerun". |
| 7.3 | **Version list** on the document page: download any version, and see who uploaded it and when. | S | Older versions download. |
| 7.4 | **Compare versions.** Show what changed between two versions, as a redline of the text. | M | Changed text is shown in green and red. |

---

## Order

1. **Part 1 (agent chat)** and **Part 2 (Word)**. These are the biggest gaps compared with Harvey and Mike. Both need the API key on the server to test with real AI.
2. **Part 5 (sharing)**. Firms ask about access control early.
3. **Parts 3, 4, 6 and 7.**

Total: about 4 weeks for one developer.

## Needed before starting

- **The Anthropic API key on the server**, in `deploy/app.env` as `ANTHROPIC_API_KEY`. Parts 1, 2, 4 and 6 can only be tested with real AI.
- **One or two real (or realistic) Word contracts**, to test tracked changes in Part 2.
