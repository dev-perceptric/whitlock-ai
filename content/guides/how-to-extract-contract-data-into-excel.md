---
kind: how-to
title: How to Extract Contract Data Into Excel With AI
h1: How to Extract Contract Data Into Excel With AI
description: Choose the columns, set one format for each answer and calculate notice dates in Excel. With a template, filled rows, formulas and a prompt.
figure: table
beside: files, sorter
demo: tables
next: best-contract-data-extraction-software, how-to-write-a-due-diligence-issues-list, how-to-abstract-a-lease
checked: 2026-12-26
---

To extract contract data into Excel, use one row for each contract and one column for each question. Decide the format of every answer before you start, and record the section or page beside it. AI can read the contracts and fill the first draft. Let Excel calculate the dates, and have a person compare the important cells with the contracts.

[demo]

## What to decide first

Write down the questions before you choose a column. A finance team asks, “What do we pay, and when can we leave?” A buyer’s lawyer asks, “Which contracts need consent?” These lead to different spreadsheets.

Then collect the files.

- the signed version of each contract, since a draft may have the same name
- every amendment, order form and renewal letter
- the master agreement, when an order form relies on its terms

Put a contract and its amendments together before you extract anything. An amendment that is treated as a separate contract produces two rows that disagree.

## Contract data template for Excel

Copy this list, and turn each line into a column heading. Setting the format first prevents most of the cleaning later.

| Column | What to record | Format |
| --- | --- | --- |
| File | The exact file name | Text |
| Counterparty | Full legal name from the signature block | Text |
| Amendments | Number and date of each one read | Text |
| Effective date | The date the term begins | Date |
| Term in months | Length of the current term | Number |
| Term ends | Calculated in Excel | Date |
| Renewal | Automatic, by notice, or none | One of three choices |
| Notice in days | Notice needed to stop renewal | Number |
| Last day for notice | Calculated in Excel | Date |
| Annual fee | Amount in one currency, with no words | Number |
| Liability cap | Amount or formula, or “No cap” | Text |
| Consent to assign | Yes, No or Not stated | One of three choices |
| Source | Section and page for each key answer | Text |
| Checked by | Initials and date | Text |

Use “Not stated” when a contract is silent. An empty cell then means that nobody has looked yet.

## How to extract the data

### 1. Test the questions on three contracts

Choose a short contract, a long one and one with an amendment. Answer every question by hand. If you cannot answer one from the text, the question is unclear, and an AI tool will have the same trouble.

“What is the term?” can produce “three years”, “until August 31” or “see Section 9”. Ask instead: “How many months is the current term, after all amendments?”

### 2. Set up the sheet

Enter the headings, then choose **Home** and **Format as Table**. Excel adds a filter to each heading. Use **View**, **Freeze Panes** and **Freeze Top Row** to keep the headings in sight.

For a column with fixed choices, select the cells and go to **Data**, then **Data Validation**. Under **Allow**, choose **List**, and type the choices in the **Source** box: Automatic,By notice,None.

### 3. Extract the words, then the value

Ask for the quotation and the answer together. If the contract says “sixty (60) days prior to the end of the then-current term”, the value is 60 and the quotation shows what it counts from. A value alone hides a wrong reading.

### 4. Calculate the dates in Excel

Ask AI for the effective date, the months and the days. Do the arithmetic in the sheet, where anyone can inspect it. If the effective date is in D2, the months in E2 and the notice days in H2, these formulas work:

- Term ends, in F2: **=EDATE(D2,E2)-1**
- Last day for notice, in I2: **=F2-H2**

[EDATE](https://support.microsoft.com/en-us/excel/functions/edate-function) moves a date by whole months. The “-1” gives the day before the anniversary, which is how most fixed terms are counted. Read the clause, because some contracts run through the anniversary itself.

> A date stored as text does not calculate. Use [DATEVALUE](https://support.microsoft.com/en-us/excel/functions/datevalue-function) to convert it, then format the cell as a date.

### 5. Check by column

Read down one column at a time. Your attention stays on one clause, and an odd value is easy to see among its neighbors. Use the filter to show every “Not stated”, and search those contracts yourself.

## Example of extracted contract data

Tilden Hardware has four supplier contracts and wants to know what it can leave during 2027.

| Contract | Effective date | Term in months | Term ends | Notice in days | Last day for notice | Source |
| --- | --- | --- | --- | --- | --- | --- |
| Corwin Freight, services | 2025-07-01 | 24 | 2027-06-30 | 90 | 2027-04-01 | 9.1, 9.2, page 7 |
| Pell Software, license | 2026-01-15 | 36 | 2029-01-14 | 60 | 2028-11-15 | 4.1, 4.3, page 3 |
| Orrin Packaging, supply | 2024-09-01 | 36 | 2027-08-31 | 120 | 2027-05-03 | 12.1, page 9. Amendment 1, section 2 |
| Hadley Janitorial, services | 2026-10-01 | Not stated | Not stated | 30 | Any time | 6, page 2 |

| Contract | Annual fee | Liability cap | Consent to assign |
| --- | --- | --- | --- |
| Corwin Freight | $216,000 | Fees paid in the prior 12 months | Yes |
| Pell Software | $58,500 | $250,000 | No |
| Orrin Packaging | $412,000 | No cap | Yes |
| Hadley Janitorial | $31,200 | Not stated | Not stated |

The Orrin row shows why amendments belong in the same row. The original contract required 60 days of notice, which would put the last day at July 2, 2027. Amendment 1 changed it to 120 days, so the real date is May 3. A table built from the original alone would be two months late on the largest contract.

The Hadley contract has no fixed term, so a calculated date would be wrong. The words “Any time” tell the reader what the empty formula would hide.

## How to fill the table with Whitlock

1. Put the contracts in one Vault, because a review table reads every file in it. Combine each contract with its amendments in a single PDF first, since each file is one row.
2. In the Vault, choose **New**, then **Review table**. Give it a name and start with the **Commercial contract** columns or an empty table. Select **Create table**.
3. Choose **Add column** for each further question. **Write it for me** suggests the wording, and the last step sets the format, such as Date, Money or Yes / No.
4. Select the **Fill** button, which shows how many cells are empty.
5. Select a cell to see the quotation and the page. Use **Edit answer** to correct it, then **Mark row verified**.
6. Choose **Download**, then **Excel, with a Sources sheet**. The second sheet lists the question, quotation and page behind each answer.

**Ask about this table** answers questions across the rows, such as “Which contracts have no liability cap?”

**Limits:** A table holds up to 20 questions. Every answer arrives in Excel as text, and a date looks like March 4, 2027, so convert dates and amounts before you calculate. Whitlock reports what a contract says, and you add the calculated columns in Excel.

## A contract data prompt for any AI tool

```
Extract data from the attached contract and its amendments. Return one row as tab-separated text that I can paste into Excel.
Columns, in this order: File, Counterparty, Amendments, Effective date, Term in months, Renewal, Notice in days, Annual fee, Liability cap, Consent to assign.
Formats: dates as YYYY-MM-DD. Months, days and fees as numbers with no words or symbols. Renewal is Automatic, By notice or None. Consent to assign is Yes, No or Not stated.
Give the terms that apply today, after all amendments.
Write "Not stated" when the contract does not say. Do not calculate or guess a date.
Under the row, list each column with the exact quotation, the section and the page. If an amendment changed the term, quote both versions.
Then list anything that is unclear or that two sections state differently.
```

Run it on one contract at a time. A chatbot that receives thirty files at once may skip some, and the finished table will not show which.

## Checks before anyone uses the spreadsheet

- Count the files and count the rows. The numbers should match, apart from contracts you joined on purpose.
- Compare every date, amount and notice period with the contract. These cells lead to action.
- For the other columns, check a sample of ten rows. If you find more than one error, check the whole column.
- Sort each date column and look at both ends. A term that ends in 1927 or 2107 is a typing or reading error.
- Open the scanned contracts yourself. Faint text and handwritten changes are easy for software to misread.
- Record who checked each row and when.

If the contracts are leases, the columns are different. Start with [the lease abstract template](/blog/how-to-abstract-a-lease). If the table is for an acquisition, the next document is usually [a due diligence issues list](/blog/how-to-write-a-due-diligence-issues-list).

[faq]
Q: Can Excel import a contract directly from a PDF?
A: Excel can import tables from a PDF through Data, Get Data, From File and From PDF. That helps with a price schedule. It does not read clauses, so you still need a person or an AI tool for terms such as renewal and liability.
Q: How many columns should the table have?
A: Ten to fifteen are enough for most reviews. Every column adds a check for every contract, so 12 columns and 80 contracts already mean 960 cells.
Q: Should I put the full clause in the spreadsheet?
A: Put the value in the main table and the quotation on a second sheet. The table stays readable, and the reviewer can still see the exact words.
Q: How do I keep the spreadsheet current?
A: Name one person who adds each new contract and amendment, and record the date of the last update at the top. Without an owner, the notice dates are the first thing to become wrong.
[/faq]

## Sources

- [Create and format tables](https://support.microsoft.com/en-us/excel/get-started/create-and-format-tables), Microsoft Support
- [Apply data validation to cells](https://support.microsoft.com/en-us/excel/get-started/apply-data-validation-to-cells), Microsoft Support
- [Freeze panes to lock rows and columns](https://support.microsoft.com/en-au/office/freeze-panes-to-lock-rows-and-columns-dab2ffc9-020d-4026-8121-67dd25f2508f), Microsoft Support
- [EDATE function](https://support.microsoft.com/en-us/excel/functions/edate-function), Microsoft Support
- [DATEVALUE function](https://support.microsoft.com/en-us/excel/functions/datevalue-function), Microsoft Support
- [Import data from data sources](https://support.microsoft.com/en-us/excel/import-data-from-data-sources-power-query), Microsoft Support
