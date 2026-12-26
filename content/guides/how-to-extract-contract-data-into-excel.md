---
kind: how-to
title: How to Extract Contract Data Into Excel With AI
h1: How to Extract Contract Data Into Excel With AI
description: How to extract contract data into Excel: pick the columns, pull the terms with AI and calculate notice dates. With a template, formulas and a prompt.
figure: table
beside: files, sorter
demo: tables
next: best-contract-data-extraction-software, how-to-write-a-due-diligence-issues-list, how-to-abstract-a-lease
checked: 2026-12-26
---

To extract contract data into Excel, set up one row for each contract and one column for each question, decide the format of every answer before you start, and record the section or page beside it. Let AI read the contracts and fill in the first draft. Let Excel do the date math. Then have a person compare the important cells with the contracts.

Pulling data out of one contract is easy. Pulling the same data out of 80, in a way you can sort, filter and trust, is where people get stuck. Below, we’ll build that spreadsheet together, with a column template, the formulas for notice dates, a filled example with four contracts and a prompt you can use in any AI tool.

[demo]

## Before you start: decide what the spreadsheet is for

It’s tempting to open Excel and start typing headings. Hold off for a minute, and write down the questions first.

Different readers need different spreadsheets. A finance team asks, “What do we pay, and when can we leave?” A buyer’s lawyer asks, “Which contracts need consent?” Those are two different tables.

### Every column costs you a check on every contract

It’s easy to add a column because it might be useful. Here’s what it adds up to for a client with 80 contracts:

[shot xls-cells] Three extra columns “just in case” mean 240 more cells to check. Ten to fifteen columns are enough for most reviews.

### Collect the right files

- **The signed version of each contract,** since a draft may have the same name
- **Every amendment, order form and renewal letter**
- **The master agreement,** when an order form relies on its terms

Put each contract together with its amendments before you extract anything. If you treat an amendment as a separate contract, you’ll end up with two rows that disagree.

## Contract data template for Excel

Copy the list and turn each line into a column heading. The Format column matters as much as the others, because setting the format first prevents most of the cleaning later.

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

**Pro tip:** write “Not stated” when a contract is silent. Then an empty cell can only mean one thing, which is that nobody has looked yet.

## How to extract contract data into Excel, step by step

### Step 1. Test your questions on three contracts

Choose a short contract, a long one and one with an amendment, then answer every question by hand. If you can’t answer one from the text, the question is unclear, and an AI tool will have the same trouble with it.

Take “What is the term?” as an example. It sounds clear until you see what comes back:

[shot xls-question] Three correct answers that you can’t sort, or one number that you can. The question decides which one you get.

### Step 2. Set up the sheet

Enter your headings, then choose **Home** and **Format as Table**. Excel adds a filter to each heading. To keep the headings in sight while you scroll, go to **View**, **Freeze Panes** and **Freeze Top Row**.

Some columns only allow a few fixed choices, like the renewal type. For those, you can add a dropdown:

1. Select the cells and go to **Data**, then **Data Validation**.
2. Under **Allow**, choose **List**.
3. Type the choices in the **Source** box: Automatic,By notice,None.

### Step 3. Extract the words, then the value

Always ask for the quotation and the answer together. Here’s an example of why, from a software license:

[shot w-doc-calder] The value is 60. The marked words tell you what those 60 days count from, and that silence means another year.

If all you had was the value, you’d never know that somebody read the clause wrong. With the sentence beside it, you’d see it in five seconds.

### Step 4. Calculate the dates in Excel

Ask AI for three things only: the effective date, the months and the days. Then do the arithmetic in the sheet, where anyone can inspect it. Here’s one row from the example further down:

[shot xls-formula] Three cells are read from the contract. The two marked ones are Excel’s job.

If the effective date is in D2, the months in E2 and the notice days in H2, you can use these formulas:

- Term ends, in F2: **=EDATE(D2,E2)-1**
- Last day for notice, in I2: **=F2-H2**

[EDATE](https://support.microsoft.com/en-us/excel/functions/edate-function) moves a date by whole months. The “-1” gives you the day before the anniversary, which is how most fixed terms are counted. Do read the clause, though, because some contracts run through the anniversary itself.

> A date stored as text does not calculate. Use [DATEVALUE](https://support.microsoft.com/en-us/excel/functions/datevalue-function) to convert it, then format the cell as a date.

### Step 5. Check one column at a time

Read down a column instead of across a row. Your attention stays on one clause, and an odd value is easy to see among its neighbors.

When you’ve finished a column, use the filter to show every “Not stated”, and search those contracts yourself.

## Contract data extraction example: four suppliers, one year to leave

Tilden Hardware has four supplier contracts and wants to know which ones it can leave during 2027. The first table holds the dates:

| Contract | Effective date | Term in months | Term ends | Notice in days | Last day for notice | Source |
| --- | --- | --- | --- | --- | --- | --- |
| Corwin Freight, services | 2025-07-01 | 24 | 2027-06-30 | 90 | 2027-04-01 | 9.1, 9.2, page 7 |
| Pell Software, license | 2026-01-15 | 36 | 2029-01-14 | 60 | 2028-11-15 | 4.1, 4.3, page 3 |
| Orrin Packaging, supply | 2024-09-01 | 36 | 2027-08-31 | 120 | 2027-05-03 | 12.1, page 9. Amendment 1, section 2 |
| Hadley Janitorial, services | 2026-10-01 | Not stated | Not stated | 30 | Any time | 6, page 2 |

And the second one holds the money and the consent terms for the same four contracts:

| Contract | Annual fee | Liability cap | Consent to assign |
| --- | --- | --- | --- |
| Corwin Freight | $216,000 | Fees paid in the prior 12 months | Yes |
| Pell Software | $58,500 | $250,000 | No |
| Orrin Packaging | $412,000 | No cap | Yes |
| Hadley Janitorial | $31,200 | Not stated | Not stated |

### Orrin Packaging: the amendment moves the date by two months

This is why amendments belong in the same row. The original contract required 60 days of notice. Amendment 1 changed that to 120:

[shot xls-orrin] Build the table from the original alone and you’d send the notice in June, feeling early. It would be too late, on the largest contract of the four.

### Hadley Janitorial: some rows shouldn’t have a date

This contract has no fixed term, so any calculated date would be wrong. Writing “Any time” tells the reader something that an empty formula would hide.

## How to fill the table with Whitlock

If you’d rather not copy and paste between a chat and a spreadsheet, you can build the same table in Whitlock.

### Put the contracts in one place

[shot w-vault] Six vendor contracts in a Vault, each labeled by type. Word files and PDFs can sit side by side.

1. Put the contracts in one Vault, because a review table reads every file in it. Combine each contract with its amendments in a single PDF first, since each file is one row.
2. In the Vault, choose **New**, then **Review table**. Give it a name and start with the **Commercial contract** columns or an empty table. Select **Create table**.
3. Choose **Add column** for each further question. **Write it for me** suggests the wording, and the last step sets the format, such as Date, Money or Yes / No.
4. Select the **Fill** button, which shows how many cells are empty.
5. Select a cell to see the quotation and the page. Use **Edit answer** to correct it, then **Mark row verified**.
6. Choose **Download**, then **Excel, with a Sources sheet**. The second sheet lists the question, quotation and page behind each answer.

Here are the same six contracts once the table is filled:

[shot w-table] Four of the six renew by themselves, and one has no liability cap. That’s two emails to the client you can write already.

### Check the answer against its sentence

“No cap” is a strong thing to tell a client, so open that cell before you do:

[shot w-table-cell] The sentence comes from the Calder license we read in step 3 above. You don’t have to take anybody’s word for it.

Once the table is full, you can put questions to all the rows at once with **Ask about this table**. For example: “Which contracts have no liability cap?”

### See which date comes first

A spreadsheet doesn’t tap you on the shoulder. Whitlock also puts the notice and end dates from your contracts in one list:

[shot w-dates] The next 12 months in order, with the days left. January 31 comes first, and two leases share it.

### Three limits to plan around

- **Columns:** A table holds up to 20 questions.
- **Formats:** Every answer arrives in Excel as text, and a date looks like March 4, 2027. Convert your dates and amounts before you calculate.
- **Calculations:** Whitlock reports what a contract says. The calculated columns are yours to add in Excel.

## A contract data prompt for any AI tool

This prompt returns one row that you can paste straight into the template above:

```
Extract data from the attached contract and its amendments. Return one row as tab-separated text that I can paste into Excel.
Columns, in this order: File, Counterparty, Amendments, Effective date, Term in months, Renewal, Notice in days, Annual fee, Liability cap, Consent to assign.
Formats: dates as YYYY-MM-DD. Months, days and fees as numbers with no words or symbols. Renewal is Automatic, By notice or None. Consent to assign is Yes, No or Not stated.
Give the terms that apply today, after all amendments.
Write "Not stated" when the contract does not say. Do not calculate or guess a date.
Under the row, list each column with the exact quotation, the section and the page. If an amendment changed the term, quote both versions.
Then list anything that is unclear or that two sections state differently.
```

Run it on one contract at a time. If you give a chatbot thirty files at once, it may skip some, and the finished table won’t show you which.

## What to check before anyone uses the spreadsheet

People will act on this table without opening the contracts, so go through these checks first:

- **The count:** Count the files, then count the rows. The numbers should match, apart from contracts you joined on purpose.
- **Dates, amounts and notice periods:** Compare every one with the contract. These are the cells that lead to action.
- **All the other columns:** Check a sample of ten rows. If you find more than one error, check the whole column.
- **The extremes:** Sort each date column and look at both ends. A term that ends in 1927 or 2107 is a typing or reading error.
- **Scans:** Open the scanned contracts yourself, since faint text and handwritten changes are easy for software to misread.
- **Your own record:** Write down who checked each row, and when.

### If your contracts are leases, or there’s a deal behind them

Leases need a different set of columns, so start with [the lease abstract template](/blog/how-to-abstract-a-lease). And if the table is for an acquisition, the next document you’ll be asked for is usually [a due diligence issues list](/blog/how-to-write-a-due-diligence-issues-list).

[faq]
Q: Can Excel import a contract directly from a PDF?
A: Partly. Excel can import tables from a PDF through Data, Get Data, From File and From PDF, which helps with a price schedule. It doesn’t read clauses, so for terms such as renewal and liability you still need a person or an AI tool.
Q: How many columns should the table have?
A: Ten to fifteen for most reviews. Every column adds a check for every contract, so 12 columns and 80 contracts already mean 960 cells.
Q: Should I put the full clause in the spreadsheet?
A: Yes, but on a second sheet. Keep the value in the main table and the quotation on the other one, so the table stays readable and your reviewer can still see the exact words.
Q: How do I keep the spreadsheet current?
A: Give it an owner. Name one person who adds each new contract and amendment, and record the date of the last update at the top. Without an owner, the notice dates are the first thing to go wrong.
[/faq]

## Sources

- [Create and format tables](https://support.microsoft.com/en-us/excel/get-started/create-and-format-tables), Microsoft Support
- [Apply data validation to cells](https://support.microsoft.com/en-us/excel/get-started/apply-data-validation-to-cells), Microsoft Support
- [Freeze panes to lock rows and columns](https://support.microsoft.com/en-au/office/freeze-panes-to-lock-rows-and-columns-dab2ffc9-020d-4026-8121-67dd25f2508f), Microsoft Support
- [EDATE function](https://support.microsoft.com/en-us/excel/functions/edate-function), Microsoft Support
- [DATEVALUE function](https://support.microsoft.com/en-us/excel/functions/datevalue-function), Microsoft Support
- [Import data from data sources](https://support.microsoft.com/en-us/excel/import-data-from-data-sources-power-query), Microsoft Support
