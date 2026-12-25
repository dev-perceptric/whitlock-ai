# The case library

Whitlock can keep its own copy of US court opinions. Chat's case law search, reading a case, and the
citation check use it first. Firms do not need a CourtListener key, and most questions use none of the
125 requests a day that CourtListener gives a free account.

## Where the cases come from

Free Law Project publishes everything in [CourtListener](https://www.courtlistener.com/help/api/bulk-data/)
as files, refreshed about every three months. `scripts/load-cases.ts` reads them straight from the public
store and keeps only the courts asked for. By default that is the US Supreme Court and the 13 federal
courts of appeals. Cases that CourtListener hides from search engines for privacy are left out.

## Loading it on the server

GitHub → Actions → **Load case library** → Run workflow.

GitHub lists the workflow only while its file is on the repository's default branch. The same script also
runs by hand on the server: `bash /docker/whitlock/deploy/cases.sh check`, `load` or `stop`.

1. `check` shows the free disk space, what is loaded, and how a running load is doing. It changes nothing.
2. `load` starts a load in its own container and returns. The load goes on for hours, uses up to 2
   processors and 3 GB of memory, and does not restart the app. The default courts
   are about 1.6 million cases and take about 23 GB. It refuses to start with under 40 GB of free disk.
3. `stop` ends a load. Whitlock keeps using what was loaded before. The next load starts over.

Whitlock starts using a court only when the whole load is done, within five minutes. Load again after each new
set of files (around the end of March, June, September and December): only opinions that changed are
written, cases that CourtListener removed are deleted, and the library stays usable while it runs.

To add courts, give their ids, such as `scotus,ca2,ny,nyappdiv`. The ids are on
[CourtListener's list](https://www.courtlistener.com/help/api/jurisdictions/).

## When CourtListener's website is still asked

With one `COURTLISTENER_TOKEN` for all of Whitlock:

- a court that is not in the library, or the assistant sets `newest`
- dates after the library's last refresh, or fewer than 3 results in the library
- a case or a citation that is not in the library. A case read this way is kept for 90 days.
- court dockets (`docs/LITIGATION.md`), which are not in the library

If the limit is reached, search still gives the library's results, and the assistant is told what was not
searched. A citation that could not be looked up is shown as "Could not check", never as made up.

## Good to know

- The search matches words and phrases, not meaning.
- The library does not say whether a case has been overruled.
- The nightly backup leaves the library's rows out (`deploy/backup.sh`).
- The tables are in `db/migrations/040_case_library.sql`. They hold public data, shared by every firm.
