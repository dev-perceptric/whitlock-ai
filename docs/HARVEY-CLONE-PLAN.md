# Whitlock: Harvey-style UI and feature plan

Goal: make Whitlock look and work like Harvey, in Whitlock's own name, logo and colors. We copy the layout, screens and flows. We do not copy Harvey's logo, icons, images or text.

Sources: Harvey's public help center and product pages, your Harvey screenshots, and the Mike code (github.com/ninjahawk/mike). Many Harvey help pages need a login, so exact spacing and colors should come from more screenshots (see the end).

## 1. How Harvey is laid out

| Area | What it does |
| --- | --- |
| **Left sidebar** | Main tools: Assistant (called "Threads" in help), Vault, Workflows, History, Library. Search at the top (⌘K). Recent work in reach. Vault list can collapse. |
| **Assistant** | One big prompt box. Modes: Ask, Analyze, Draft, plus Fast vs Standard. Attach files or pick sources: Vault, web search, EDGAR, LexisNexis, EUR-Lex. Every claim has a citation. Can draft and edit Word files (edits come back as tracked changes). Plan Mode and a Context Panel for big tasks. Share threads. |
| **Vault** | Projects list in its own sidebar. Each project holds up to 100,000 files. Syncs from iManage, SharePoint, Google Drive, Box. Private by default; share as view, edit or full access. |
| **Review tables** | One column per data point, one row per file. Column types: date, currency, verbatim quote, and more. Each cell links to the source text. Reviewers can verify, flag, comment on and assign rows. One-click sets of 25+ columns for merger agreements, SPAs, leases, LPAs and court opinions. |
| **Workflows / Agents** | Ready-made workflows suggested by practice area. Shows a plan to approve before it runs, then shows progress. Agent Builder: describe the result and it drafts the instructions. |
| **Library** | Saved Workflows, Review table templates, Prompts, Playbooks, Examples, Templates. |
| **History** | Past threads. Filter by keyword, date, client or number of files. |
| **Spaces** | Shared workspaces with people outside the firm, with admin approval. |
| **Word add-in** | Ask mode and Edit mode inside Word. Playbook review. Suggested edits listed, applied one by one or all at once. |

## 2. What Mike has that we can learn from

Mike's official code (github.com/open-legal-products/mike) is now under the MIT license, so parts can be reused with its notice kept (`THIRD_PARTY_NOTICES.md`). Older copies, such as ninjahawk/mike, are still AGPL: read those for ideas only.

- Sidebar: Assistant, Projects, Tabular Review, Workflows.
- Chat tools the AI can call: list, read and search documents, read table cells, list and read workflows, generate a Word file, edit a Word file with tracked changes.
- Review table column formats: free text, bulleted list, number, percentage, money amount, currency, yes/no, date, tags. Click a cell to open a side panel with the quote. Chat about the table. Excel export.
- 14 built-in workflows: NDA, SPA, credit agreement, change of control, commercial lease, LPA, shareholder agreement, employment agreement, supply agreement, e-discovery and others.
- Practice areas used to sort workflows: Corporate, Finance, Litigation, Real Estate, Tax, Employment, IP and more.
- File versions ("upload new version") and Word-to-PDF viewing.

## 3. Where Whitlock is today

| Feature | Harvey | Mike | Whitlock now |
| --- | --- | --- | --- |
| Chat with citations | Yes | Yes | Yes, no streaming |
| Pick sources in chat | Vault, web, EDGAR, case law | Projects | One Vault per chat |
| Draft and edit Word files | Yes, tracked changes | Yes, tracked changes | No |
| Vault projects | Yes, folders, 100K files | Yes | Yes, flat list |
| Review tables | Typed columns, flag, assign | Typed columns, side panel | Text answers + quote + page |
| Preset column sets | Yes | Yes | 7 quick-add columns |
| Workflows | Hundreds, by practice area | 14 | 4 |
| Library | Yes | No | No |
| History with search | Yes | Sidebar list | Chat list only |
| Sharing | Vaults, threads, Spaces | Projects, workflows | Whole firm sees Vaults |
| Word add-in | Yes | No | No |
| Firms kept separate | Yes | One firm | Yes |

## 4. Build order

### Phase 1: look and feel like Harvey (build first)

1. **App shell.** Thin left sidebar: Assistant, Vault, Workflows, History, Library, with icons. Search button at the top (⌘K). Recent threads under the main items. Firm switcher and user menu at the bottom. Sidebar can collapse.
2. **Assistant home.** A large prompt box in the middle of the page. Under it: an Ask / Draft switch, an "Add files" button, and source chips (pick a Vault, later web and EDGAR). Workflow cards below the box.
3. **Live answers.** Stream the answer as it is written. Show "thinking" steps while it works. Citation chips in the text.
4. **Split view.** Clicking a citation opens the document in a right-hand panel with the quote highlighted. The chat stays on the left.
5. **Vault v2.** Projects shown as a grid of cards. A project page with a files table (name, type, pages, added by, date, status), folders, drag-and-drop upload, and an "Ask about this Vault" button that opens Assistant with the Vault chosen.
6. **Review tables v2.** Column types (text, verbatim quote, date, money, yes/no, number, tags). Click a cell to open the side panel with the quote on its page. Mark rows as verified or flagged. Ready-made column sets for NDA, lease, SPA, merger agreement and employment agreement. Excel export next to CSV.
7. **History page.** All past threads with search and date filters.
8. **Small fix seen in your screenshot.** Chrome autofilled your own name and password into the "Add a member" form. Turn off autofill on that form.

### Phase 2: deeper features

9. **Draft mode.** Write a full document and download it as Word. Edit an uploaded Word file and return tracked changes.
10. **Library.** Saved prompts, review table templates and workflows, shared across the firm.
11. **Workflow gallery.** 20+ workflows sorted by practice area, with a plan step shown before each run.
12. **Sharing.** Vaults private by default; share with people as view or edit. Share threads.
13. **Knowledge sources.** Web search and SEC EDGAR (EDGAR has a free public API).
14. **File versions.** Upload a new version of a file and keep the old one.

### Phase 3: later

15. Word add-in (Ask and Edit modes inside Word).
16. Connectors: Google Drive, SharePoint, iManage.
17. Agent Builder: describe a task and Whitlock writes the workflow.
18. Spaces for clients and outside lawyers.
19. Matters and ethical walls.

## 5. Needed from you

- Screenshots of Harvey's Assistant home, a Vault project page, a review table and a workflow run. The public pages don't show exact spacing and colors, so these let me match the look closely.
- An Anthropic API key on the server, so streaming, drafting and review tables can be tested with real AI.
