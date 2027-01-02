# Drafting sets

Three tools for deal work: a clause library, a closing checklist and a document set.

## Clause library

- Save a clause from any file ("Save as clause" on the file page takes the selected text), from
  the Library's Clauses tab, or from Word (the Clauses tab of the add-in saves the selection).
- Each clause has a name, a type, notes on when to use it, and the file it came from.
  Everyone in the firm can use the clause. The file's name and link show only to people who can open
  it. Standard forms in the Library work the same way.
- Search by words in the Library, in Word, or in chat ("use our clause library for an indemnity").
- In Word, "Insert at cursor" first fits the clause to the open document: party names and defined
  terms (Supplier, Customer, Agreement and the like) are changed to the ones the document defines.
  The pane lists each change it made.
- The person who saved a clause, or a firm admin, can edit or delete it.

## Closing checklist

- On a purchase agreement, "Closing checklist" lists every document, signature, consent, filing,
  payment and condition the agreement requires, with who is responsible and the section that
  requires it. Each section opens the agreement at its page. A long agreement is read in parts, start to
  finish, and the lists are joined.
- The team sets each item's status (open, requested, received, done, waived), adds notes and
  extra items, and exports the list as CSV. Changes need edit access to the Vault.

## Document set

- On a term sheet, "Draft document set" drafts four Word files into the same Vault: the purchase
  agreement, the disclosure schedules, an officer's certificate and a board consent.
- The drafts follow the firm's standard form for purchase agreements, if one is marked in the
  Library, and the person can see it.
- Every draft must use the same party names and defined terms. The set page lists any draft that
  does not, so it can be fixed before it goes out.
- Drafting needs edit access to the Vault. It runs in the background, and the person gets a
  notification when the drafts are ready. It counts the drafts that were saved.
- If the server restarts while it's drafting, or the term sheet is deleted, the set shows as failed
  with the reason. Start it again to get a full set.

## Editing in the reading view

- **Edit** opens a Word file for typing. Enter starts a new paragraph, Shift+Enter a new line.
- **Save new version** keeps the old version. Each change is tracked in the name of the person who typed it.
- If someone else saved first, nothing is saved and the edits stay on screen.
- Locked form fields, footnotes, headers and comments can't be edited here. Bold and other formatting can't be changed here.
- A PDF or text file is edited as a Word copy, which keeps the words and not the layout.

## Tracked changes in Word files

- Whitlock reads all the text in a paragraph, including links, form fields, tabs, line breaks, text
  boxes and words added with tracked changes. It says so if part of a file couldn't be read.
- Each edit stays with the paragraph it was written for. When the same wording shows up more than
  once and it isn't clear which one is meant, the edit is left out. Overlapping edits are left out too.
- Edits that weren't made are listed with the reason, so you can make them by hand.
- In Word files made from an answer, a number in brackets is dropped only when it's one of that
  answer's sources. Blanks and amounts like [30] stay.

## Editing a draft

- Any answer in your own thread opens as a document you can type in ("Open draft" or "Open as
  document"). Changes save on their own. People you share the thread with can read it.
- The answer in the thread is never changed. Your version is kept next to it (`messages.edited`), and
  "Original" goes back to the answer as written.
- Copy, Word files, Save to Vault and follow-up questions all use your version.
- A draft shared in a Space stays as it was when you shared it. Share it again to update it.
- `lib/draft-doc.ts` turns Markdown into the editor's document and back. If you teach
  `components/Markdown.tsx` or `lib/docx.ts` something new, add it there too.

## Court format

- On any draft in a thread, and on a finished workflow run, "Court format" asks for the court, the
  case, the paper and the signer, then builds a Word file laid out for filing.
- **Standard court paper:** caption, 12 point double-spaced text, 1 inch margins, page numbers and a
  signature block. It covers Federal Rules of Civil Procedure 10(a) and 11(a). Local rules can ask
  for more, such as a cover page or 14 point type.
- **California pleading paper:** 28 numbered lines for California state courts, from California Rules
  of Court 2.104 to 2.111. Every line of type is exactly 24 points tall with no space between lines,
  so keep that spacing when you change `lib/court-docx.ts`.
- The date and signature are always left blank. Source marks like [2] are left out.
- The signer's details are kept in that person's browser (`wl-court-signer`). Case details aren't.
- Not covered yet: federal courts in California, tables of contents and authorities, certificates of
  service, and word limits.
