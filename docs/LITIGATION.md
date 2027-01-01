# Litigation facts and docket sync

Tools for case work: a facts table, a chronology, questions against the facts, and court docket sync.

## Facts table

- On a Vault, "Facts" opens the facts page. "Read new files" pulls people, organizations, dates
  and events out of each file, each with the quote and page it came from.
- Only new or changed files are read again. One read runs per Vault at a time.
- Long files are read in parts, to the end. A file over 150,000 characters that was read before this
  was added shows up as a file to read again.
- A file with no text is named and stays on the list of files to read.
- The same person under different names ("J. Smith", "John Smith", "Mr. Smith") is merged into one
  entry, with the other names kept as aliases. Two people are merged only when the match is clear.
- Every row links to its file, opened at the page with the quote marked.
- People with edit access can add, change and delete facts, rename people, set their role and
  merge two entries. Facts a person added or changed are kept when the file is read again.

## Chronology

- The Timeline tab lists events by date, grouped by year, and filters by person or issue.
- "Word chronology" exports the same list as a Word table: date, event, people and citation
  ("file, p. N"), one row per event.

## Who knew what, when

- The "Who knew what, when" tab answers a question from the facts. The answer cites the earliest
  file that supports it and says how sure it is (Sure, Fairly sure, Not sure).
- Without an AI key, the demo answer finds the earliest fact that names the person and the topic.

## Docket sync

- On an open matter, "Court dockets" links a federal case by its CourtListener docket link and picks
  the matter's Vault for filings. It needs `COURTLISTENER_TOKEN`.
- New docket entries and their free RECAP documents are added to the Vault. The first sync imports
  documents for the latest 10 entries only, and sends no notice.
- Later syncs notify the matter's team (minus anyone behind an ethical wall) about each new filing.
- Dockets are checked every 6 hours. "Check now" checks one at once.
- Only free documents are imported. Paid PACER documents are not fetched.
