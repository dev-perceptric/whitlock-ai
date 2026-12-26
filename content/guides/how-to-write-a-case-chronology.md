---
kind: how-to
title: How to Write a Case Chronology With AI
h1: How to Write a Case Chronology With AI
description: Turn case documents into one dated table with sources, conflicts and gaps. Includes the columns to use, a worked example and a prompt to copy.
figure: clock
beside: files, timeline
demo: events
next: best-case-chronology-software, how-to-write-a-deposition-outline, how-to-summarize-a-deposition
checked: 2026-12-26
---

To write a case chronology, collect the documents, list every dated event with its source, combine duplicates into one table in date order, and mark the points where documents disagree. Add new events as discovery continues. AI can extract the events from a large set of documents. A person should confirm the important dates and decide which events matter.

[demo]

## What does a case chronology contain?

A case chronology is a table with one row for each event. Four columns are enough for most cases, and three more help when the facts are disputed.

| Column | What to record |
| --- | --- |
| Date | The date and time, in one format. Mark dates that are approximate |
| Event | One fact in neutral words |
| People | Who took part, who saw it and who was told |
| Source | The document with its page, or the testimony with its page and line |
| Issue (optional) | The claim, defense or element it relates to |
| Disputed (optional) | Who disputes it, and the source for the other version |
| Bates number (optional) | The production number, so the exhibit is easy to find |

Keep legal arguments and strategy out of the table. A neutral table can be given to an expert or used to prepare a witness, and a table with your comments cannot.

## What to collect first

- The pleadings, contracts, emails, reports, records and testimony. Include text messages and calendars, which often fix a date that nobody remembers.
- The names of the main people and companies, with the other names used for each.
- The first and last dates that matter to the claims, including any limitations period.
- A list of documents that may be privileged, so their contents do not enter a version you share.

Remove exact duplicates where you can. An email thread that was produced by five people will otherwise create the same event five times.

## How to build a case chronology

### 1. Extract the events

Go through one document at a time and record every dated event that could matter. Include events that seem minor, such as a missed call. They can explain a gap later.

### 2. Separate the event from the document

This is the step that most often goes wrong. An email dated May 6 may describe a meeting on May 2. The meeting belongs on May 2. The email is a separate row on May 6 if it matters who knew what, and when.

AI makes the same mistake, because the date at the top of a document is the easiest one to find. Look for several events on one date, and check whether they are descriptions of earlier ones.

### 3. Keep the certainty of the date

Write “about March 2025” when the source says “in early spring”. The other side can attack an exact date that no document supports. For sorting, place the row at the start of the period and leave the words as they are.

### 4. Combine duplicates

If three documents describe the same event, use one row and list all three sources. Independent sources make a fact stronger, so note when two of them only repeat the third.

### 5. Record conflicts

If documents give different dates or accounts, show both and mark the conflict. Leave it open until there is a reason to prefer one, because the conflict may be the most important fact in the case.

### 6. Look for gaps

Read the dates alone, without the events. A long gap can point to missing documents, and it gives you questions for the next deposition.

### 7. Prepare a short version

The full table is a working document. For a judge, mediator or client, choose the 15 to 25 events that explain the case, and keep the source in each row.

## Example of a case chronology

A buyer sued its supplier for late delivery of equipment. The table is prepared for the supplier, whose operations manager is Ito.

| Date | Event | People | Source |
| --- | --- | --- | --- |
| Jan. 13, 2025 | Supply agreement signed. Delivery due by April 1. | Brennan, Ito | Agreement, pp. 3, 9 |
| Mar. 18, 2025 | Factory reports a two-week delay. | Ito | Factory email, p. 1 |
| Mar. 20, 2025 | Buyer’s project manager is told of the delay by telephone. | Ito, Walsh | Walsh deposition, 44:3–17 |
| Mar. 21, 2025 | Ito writes to a colleague that Walsh “took it well” the day before. | Ito | Ito email, p. 1 |
| Apr. 1, 2025 | Delivery date passes. | None named | Agreement, p. 3 |
| Apr. 15, 2025 | Goods delivered, 14 days late. | Walsh | Delivery note, p. 1 |

**Conflict:** The complaint says that the buyer first learned of the delay on April 1 (paragraph 22). Walsh testified to a call on March 20 (44:3–17), and the email of March 21 supports that date.

**Gap:** There are no messages between January 13 and March 18, which is 64 days. Request the project updates for that period.

The email of March 21 is a good test of the method. If the call had been entered on the date of the email, the table would show two calls, and the 12 days of notice before April 1 would become 11.

## How to use a chronology in federal court

A chronology made for a case is usually an internal document, so plan its use before you share it.

- **Protection.** [Rule 26(b)(3)](https://www.law.cornell.edu/rules/frcp/rule_26) ordinarily protects documents prepared in anticipation of litigation or for trial. The other side can still obtain them on a showing of substantial need and undue hardship.
- **Witnesses.** If a witness uses the chronology to refresh memory, [Federal Rule of Evidence 612](https://www.law.cornell.edu/rules/fre/rule_612) can give the adverse party a right to see it. For use before the testimony, the court decides whether justice requires it.
- **A summary as evidence.** [Rule 1006](https://www.law.cornell.edu/rules/fre/rule_1006) allows a summary or chart that proves the content of voluminous admissible records. The originals must be made available to the other parties.
- **A timeline as an aid.** A timeline that only helps the jury follow the evidence falls under [Rule 107](https://www.law.cornell.edu/rules/fre/rule_107), in force since December 1, 2024. It is not evidence, and it goes to the jury room only if all parties consent or the court orders it for good cause.

State rules on work product and exhibits may differ.

## How to write a chronology with Whitlock

Whitlock offers two ways, and the number of documents decides between them.

**For a small set of documents**

1. Create a Vault for the case, choose **Add files**, then **Upload a folder**.
2. Go to **Workflows** and open **Chronology from documents**.
3. Choose the Vault, select **Review plan**, then **Run workflow**. The first step lists the dated events in each document. The second combines them into one table and lists the conflicts.
4. Choose **Download Word**, then check the dates and edit the table there.

A run reads the whole Vault, up to 400,000 characters. If the Vault is larger, Whitlock asks for fewer or smaller files. Do not add records with protected health information, because Whitlock has no HIPAA business associate agreement yet.

**For a full case file**

1. Open the Vault, choose the **Facts** tab and select **Read files**. Each event is saved with its people, quotation and page. Whitlock reads the first 150,000 characters of each file here, so split a long transcript or report before you upload it.
2. Open **Timeline**, and filter it by person or issue.
3. Correct any event on the page, then choose **Word chronology** to download the table.
4. When a production arrives, add it to the Vault and select **Read new files**. The events you changed or added are kept.

The view **Who knew what, when** answers questions such as “Who knew about the delay before April 1?” and shows the earliest source. Whitlock cannot tell you which events a judge will find important, so the short version remains your work.

See the [case chronology page](/use-cases/case-chronologies) for a sample, or [case chronology software](/blog/best-case-chronology-software) for other tools.

## Prompt for a case chronology

```
From these documents, list every dated event as a table with four columns: Date, Event, People, Source.
Use the date the event happened, even when a later document describes it. Mark approximate dates and keep the words of the source.
Describe each event in one neutral sentence. In Source, give the document name and page.
Combine descriptions of the same event into one row and list all the sources.
After the table, list conflicts between documents, and periods longer than [30 days] with no events.
Write "Date not stated" for an important event without a date. Do not add anything that is not in the documents.
```

## What to check before you share the chronology

- Open the source behind each event that you plan to use.
- Check dates written in numbers. 04/05 can mean April 5 or May 4.
- Confirm that people with similar names have not been combined.
- Search the documents for key names, and look for events that are missing.
- Read each row for an opinion or a legal conclusion, such as “negligently”, and replace it with the fact.
- Remove privileged and confidential material.

Testimony usually adds the most rows after the first draft. A [deposition summary with page and line](/blog/how-to-summarize-a-deposition) gives you the source for each one.

[faq]
Q: What is the difference between a chronology and a timeline?
A: A chronology is usually a detailed table with sources, used by the legal team. A timeline is often a short visual version for a judge, jury or mediator.
Q: When should I start a chronology?
A: At the start of the case. A first version made from the client’s documents helps you plan discovery and prepare for depositions.
Q: Is a case chronology privileged?
A: It may be protected as work product when it is prepared for litigation, but the answer depends on the facts and the jurisdiction. Sharing it can affect that protection, so decide with care who receives it.
Q: Should a chronology include facts that hurt the client?
A: Yes, in the internal version. The legal team needs to see them early, and a gap where a harmful event belongs will be noticed by the other side.
[/faq]

## Sources

- Federal Rules of Civil Procedure: [Rule 26, duty to disclose and general provisions governing discovery](https://www.law.cornell.edu/rules/frcp/rule_26)
- Federal Rules of Evidence: [Rule 107, illustrative aids](https://www.law.cornell.edu/rules/fre/rule_107), [Rule 612, writing used to refresh a witness](https://www.law.cornell.edu/rules/fre/rule_612) and [Rule 1006, summaries to prove content](https://www.law.cornell.edu/rules/fre/rule_1006)
