---
kind: how-to
title: How to Compare Two Contracts With AI
h1: How to Compare Two Contracts With AI
description: Find every change between two drafts with Word, then judge what each one does. Also covers two different agreements, with tables and a prompt.
figure: lens
beside: clause, scales
demo: purchase
next: best-contract-comparison-software, how-to-redline-a-contract-in-word, how-to-review-a-contract-with-ai
checked: 2026-12-26
---

To compare two contracts, first decide what kind of comparison you need. For two drafts of the same contract, use Word’s **Compare** command to find every changed word, then use AI to explain what the changes do. For two different contracts, compare them by topic in a table, with the section from each. In both cases, a lawyer reads the clauses behind the differences that matter.

[demo]

## Which comparison do you need?

| Your documents | Best method | What AI adds |
| --- | --- | --- |
| Your last draft and the draft that came back | Word’s Compare | The effect of each change, and a suggested response |
| The version you approved and the one to be signed | Word’s Compare | Very little. You want an exact answer |
| The other side’s form and your own form | A table by topic | A first draft of the table, and clauses that one side lacks |
| Two offers, or an old agreement and a new one | A table by topic | The same |

Word compares the text itself, so it shows every changed word. An AI model reads for meaning, and it can pass over a small edit because the sentence still sounds right. A single “not” can be that edit.

## How to compare two drafts of the same contract

### 1. Collect the right two files

Use the last draft you sent, taken from the email that carried it. The copy on your drive may include later edits. Save the draft you received without opening it for editing.

### 2. Run the comparison in Word

Go to **Review**, then **Compare**, and select **Compare** again. Choose the draft you sent under **Original document** and the draft you received under **Revised document**. Under **Show changes at**, choose **Word level**, and under **Show changes in**, choose **New document**.

Word opens a third document with the differences as tracked changes. The two sources stay as they were. If either file contains tracked changes, Word asks whether to treat them as accepted.

> **Combine** is on the same menu and does a different job. It merges edits from several reviewers into one file.

### 3. Compare the result with the changes you were shown

Place the draft you received beside your comparison. Any difference that appears only in your comparison was made without tracking, so read it first. It is often an accident, such as text pasted from another file.

### 4. Sort the differences

Put each one in a group: commercial, legal, drafting or formatting. Work through the first two in detail. For drafting changes, check that no meaning moved with them, especially in a definition.

### 5. Follow the changes that travel

A definition may be used in twenty places. When it changes, read each clause that uses it. Then check that every cross-reference still points to the right section.

### 6. Write the response

For each difference, record whether you accept it, reject it or offer something else. This table becomes the agenda for the next call.

## Example of a contract comparison

Ashby Marine Supply is buying the assets of a boat parts distributor for $6 million. The seller returned the purchase agreement with two tracked changes and a note that said, “Minor comments attached.” The comparison in Word found four.

| Section | Our draft | Their draft | Tracked? | Effect on Ashby | Response |
| --- | --- | --- | --- | --- | --- |
| 2.3 Escrow | $600,000 for 18 months | $300,000 for 12 months | Yes | Security falls from 10% of the price to 5%, and ends six months sooner | Offer $450,000 for 18 months |
| 7.1 Survival | 18 months | 12 months | Yes | A full audit cycle may not finish in time to make a claim | Reject |
| 1.1 “Knowledge of Seller” | “actual knowledge after reasonable inquiry” | “actual knowledge” | No | Six representations use this term, and each one is now weaker | Reject, and ask about the missing mark |
| 7.4 Basket | Once claims exceed $50,000, Seller pays from the first dollar | Seller pays only the amount above $50,000 | No | On an $80,000 claim, Ashby recovers $30,000 where it would have recovered $80,000 | Reject |

The untracked edits matter as much as the tracked ones. The new basket is only a few words long, and it takes $50,000 from Ashby’s total recovery once claims pass the threshold.

**Weak summary:** “Section 7.4 was revised to clarify the basket.”

**Useful summary:** “Section 7.4 changes the basket from first-dollar to a deductible. This costs Ashby up to $50,000 in total. The change was not tracked.”

## How to compare two different agreements

Word’s Compare is a poor fit here, because almost every line will differ. Use a table with one row for each topic, and write the substance of each side in a few words.

Ashby also wants to know how this deal differs from its last purchase.

| Topic | Last purchase | This purchase | Difference | Better for Ashby |
| --- | --- | --- | --- | --- |
| Price and payment | $4 million, paid at closing less the escrow (2.1) | $6 million, paid at closing less the escrow (2.1) | Larger deal, same method | Same |
| Escrow | 10% for 18 months (2.4) | 5% for 12 months in the seller’s draft (2.3) | Half the share, for less time | Last purchase |
| Cap on indemnity | 15% of price (8.5) | 15% of price (7.5) | Same share | Same |
| Seller’s non-compete | 3 years (6.7) | Not stated | Missing from this agreement | Last purchase |
| Governing law | Delaware (11.2) | Florida (10.2) | Florida law would decide whether a new non-compete can be enforced | Lawyer to decide |

The non-compete is the most useful row, and this agreement has no text for it. Always ask what one agreement contains that the other lacks.

## Topics for a contract comparison

Copy this list and remove what does not apply.

- parties, signatories and guarantors
- scope of work, goods or assets
- price, payment dates and increases
- term, renewal and notice
- termination, and what survives it
- warranties or representations, and how they are qualified
- limits on liability, with the exceptions
- indemnities, thresholds, caps and process
- confidentiality, data and intellectual property
- assignment and change of control
- governing law, courts or arbitration
- schedules, exhibits and documents included by reference

## How to compare contracts with Whitlock

**Two drafts of one contract**

1. Open the earlier draft in its Vault. Choose **More**, then **Upload new version**, and select the later draft.
2. In the **Versions** card, choose the two versions beside **Compare** and select **Show changes**.
3. Read the page. Added words are green, removed words are red and struck through, and the total of each is at the top.

**Two different agreements**

1. Add both files to a Vault. Go to **Workflows** and open **Compare two agreements**.
2. Under **Two agreements**, mark the two files. Select **Review plan**, then **Run workflow**.
3. The first step gives a table by topic with section numbers. The second lists the five most important differences, says which agreement is better for each side, and suggests what to ask for.
4. Compare the table with the contracts, then choose **Download Word**.

**The other side’s form and yours**

Once an administrator has marked your form as the standard for its contract type, open the other side’s document. Choose **Check**, **Compare with our form** and **Compare** to see the clauses side by side.

**Limits:** The version comparison covers words and not formatting, and it reads the first 200,000 characters of each version. Use Word’s comparison as well before signing.

## A contract comparison prompt for any AI tool

```
We represent [client], the [buyer, seller, customer or supplier].
Document A is [our last draft, or the first agreement]. Document B is [their draft, or the second agreement].
Compare them by topic: price, term, termination, warranties, liability, indemnity, confidentiality, intellectual property, assignment, governing law, and any topic found in only one document.
Give a table with: Topic, Document A (quote and section), Document B (quote and section), Difference, Effect on our client.
Write "Not stated" when a document has no term on a topic. Do not describe a change as minor or clarifying. State what it does.
Then list every defined term that is defined differently, and each clause that uses it.
End with the five differences our client should discuss first, and the reason for each.
```

For two drafts, paste the output of Word’s comparison as well. The model then explains a complete list of changes and does not have to find them.

## What to check after the comparison

- Confirm which draft is which from the file names, dates and page counts.
- Look at the exhibits, footnotes, headers and signature pages. Changes there are easy to overlook.
- If a draft arrived as a PDF, compare the numbers by eye. Converting or scanning a page can alter a digit.
- Recalculate each amount in the table. In the example, $600,000 is 10% of $6 million.
- Open both contracts at every row where AI wrote “Not stated”, and search for the topic under another name.
- Run Word’s Compare once more between the final agreed draft and the signature version. The result should show no differences.

Once you know what to change, see [how to redline a contract in Word](/blog/how-to-redline-a-contract-in-word). To test the contract against your client’s needs, use the [contract review checklist](/blog/how-to-review-a-contract-with-ai).

[faq]
Q: Can ChatGPT compare two contracts?
A: It can explain differences in meaning. It may miss a small edit, so do not use it alone to confirm that two drafts match. Check first how your account stores and uses the files.
Q: How do I compare two PDF contracts?
A: Ask for the Word files first. If you have only PDFs, Word can open and convert them, and you can then compare the results. Expect false differences from line breaks and page numbers.
Q: What should I do about a change that was not tracked?
A: Point to the section and ask about it in neutral words. Most have an ordinary cause. Keep both files and your comparison, and compare every later draft from the same person.
Q: Is a blackline the same as a comparison?
A: Usually, yes. Word calls its own feature “legal blackline”, and many lawyers use blackline, redline and comparison for the same document.
[/faq]

## Sources

- [Compare document differences using the legal blackline option](https://support.microsoft.com/en-us/office/compare-document-differences-using-the-legal-blackline-option-dbfc7351-4022-43a2-a0c4-54d1898702a0), Microsoft Support
- [Combine document revisions](https://support.microsoft.com/en-us/word/combine-document-revisions), Microsoft Support
- [Opening PDFs in Word](https://support.microsoft.com/en-us/word/opening-pdfs-in-word), Microsoft Support
