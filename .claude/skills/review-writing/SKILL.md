---
name: review-writing
description: Check and edit Whitlock text before it is published. It checks facts, usefulness, voice and errors, and gives a Ship or Hold verdict. Use it on every finished draft, and when someone says "review this", "edit this", "check the claims", "does this sound like us", "does this sound like AI" or "proofread".
---

# Review the writing

Read `writing-voice` and its facts file first. Do the passes in this order, because an edit for style is wasted on a line that is not true. If the person asked for a verdict only, report and change nothing.

## 1. Facts

List every claim: numbers, prices, dates, names, features, rules, quotes and comparisons. Mark each one.

| Status | Meaning | What to do |
| --- | --- | --- |
| Supported | The source says this, with this scope | Keep it |
| Too strong | The source says less | Narrow it to what the source says |
| Unsupported | No source | Find one or remove it |
| Old | The source is over 90 days old and the fact can change | Read it again |

- Open each source. A link that looks right is not proof.
- Check scope words: all, every, only, never, always, some.
- Check Whitlock's own claims against the code and the "Never claim" table.
- Check rules and deadlines against the official text.
- Work out every date and sum again.

## 2. Usefulness

- State what the reader can do after reading. Each section must help with that. Cut the ones that do not.
- Read the first two sentences of each section. If the reader could guess them, add an example, a number or a limit that is true.
- Take each answer out of the page and read it alone. It should still name its subject, its condition and its place: "in federal court", "on the Firm plan".
- Every product mention starts from the reader's task.
- The title promises only what the article gives.

## 3. Voice

Run the check from the project folder:

```bash
npx tsx scripts/check-writing.ts content/guides/<slug>.md
```

With no file name it reads every article. **Fix** lines break a rule. **Look** lines need a person's judgment, and may be right.

Then read for what a script cannot see:

- Does each paragraph have one subject, named in its first sentence?
- Does the text follow a stock shape: a hook, three tips and a cheerful end? Change the order so that each point needs the one before it.
- Do sections open or close in the same way? Vary them.
- Is there a line that states a moral or repeats the point? Cut it.
- Do items in a list answer the same question in the same form?
- Could a line appear on any other legal software blog? Replace it with something specific.

Change only the lines that fail. Keep every fact, number, link, condition and hedge. Compare the two versions afterward, because an edit often drops a condition.

## 4. Proof

- Spelling, grammar, names and capitals. Product names match the maker's own.
- The number in the title matches the number of entries.
- Table rows match the entries. Prices match in both places.
- No unfilled marks such as `{starter` or `[confirm]`.
- Questions do not repeat a heading.
- Every link opens. Every outside fact appears in Sources.
- `npx tsx --conditions=react-server --test tests/guides.test.ts` passes.

## Verdict

Start with one word.

- **Ship:** every claim is supported and nothing is left to fix.
- **Hold:** list what is missing, most serious first, with the line and the fix.

An unsupported claim about another company, a legal rule without an official source, or anything in the "Never claim" table is always a Hold.

Ship means ready to show. Publishing still needs a yes from the person.
