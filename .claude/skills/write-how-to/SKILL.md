---
name: write-how-to
description: Write or rewrite a how-to article for Whitlock's blog, such as "How to Summarize a Deposition With AI" or "How to Review an NDA". Use it for any guide to a legal task, a template, a checklist or an example.
---

# Write a how-to

Read `writing-voice` and its facts file first. The reader has the document open and wants to finish today. A lawyer should be able to do the whole task from the article, even without Whitlock.

## Before you write

1. **State the result in one line.** "After this, a paralegal can abstract a lease with two amendments and know which dates to check."
2. **Find the workflow** in `lib/templates.ts` and read its steps. Open the screen and note the exact button names.
3. **Collect the legal facts** from the primary source: the rule, the statute or the court's own page. Record the jurisdiction, the address and the date.
4. **Choose one example matter** and use it through the article. Use plain party names and label it as an example in its heading. Never write that it is fictional or made up.
5. **Read what already ranks.** Note the questions it answers and what it leaves out. Never copy its sentences or its order.

## Layout

Follow "Layout of a how-to article" in `docs/articles-plan.md`:

1. **Answer.** The first paragraph gives the method in 40 to 80 words. It makes sense alone.
2. **Demo.** `[demo]` on its own line.
3. **What the document is,** only when the search asks for it, or when it helps to agree on the scope.
4. **What to collect first.**
5. **Template or checklist** that can be copied into Word or Excel.
6. **Steps,** each with its own `###` heading that says the step.
7. **Worked example** from the example matter.
8. **How to do it with Whitlock,** in numbered steps with the real button names in bold, then what it cannot do.
9. **Prompt** in a code fence. It works in any AI tool. It asks for the page or section behind each item, and for "Not stated" when a term is missing.
10. **What to check before you rely on it.**
11. **Questions** between `[faq]` and `[/faq]`. Three to five, none of which repeats a heading.
12. **Sources.** Every outside fact.

## What makes it worth reading

Headings stay plain. The interest comes from the text. Most sections need one of these, and none needs four.

- **Give the answer, then what a colleague would add:** the exception, the reason or the step that is slow.
- **Show the thing.** A filled row, a specific objection, or a weak comment next to a better one. If a paragraph has only advice in it, add an example.
- **Name the questions behind the task.** A partner who reads a deposition summary asks, "What did the witness admit? Where is it? What do we ask next?" Then answer them.
- **Follow the example matter.** The same lease or witness returns in the steps, the example and the checks.
- **Put numbers in the reader's terms** and show the sum. "Notice is due nine months before June 30, 2031, so by September 30, 2030."
- **Put a tip where it is needed,** in one or two sentences, as a `> ` note.
- **State the limit.** Say when AI is a poor fit, and when the task needs no software.
- **Lead into the next section** with its subject: "With the dates recorded, the rent table is next."

| Flat | Better |
| --- | --- |
| It is important to review amendments carefully. | Read the latest amendment first. In our example, it moves the expiration date from 2029 to 2031, so every notice date in the original lease is out of date. |
| Objections should be specific. | "Overbroad" alone gives the other side nothing to answer. State what is too broad and what you will produce: "Harbor Lane will produce emails from January 2023 to June 2024." |

## Legal facts

- Name the jurisdiction in the same sentence as the rule: "In federal court, a party has 30 days to respond under Rule 34(b)(2)(A)."
- Link the rule to its official text. A law firm's blog is not enough for a rule or a deadline.
- Say that state and local rules may differ when they do. Never give a deadline without its source.
- Never cite a case you have not opened. Never invent a case, a quote or a docket number.
- Explain how a task is done. Do not advise on a reader's matter or predict a result.
- Never ask the reader to put confidential or medical information into a tool without saying what to check first.

## Files

The article is `content/guides/<slug>.md`, with its settings at the top and its text below. Its day is in `content/schedule.json`. `lib/guide-text.ts` shows the marks a file can use. A title has at most 60 characters and a description at most 160.

When the draft is complete, run `review-writing`.
