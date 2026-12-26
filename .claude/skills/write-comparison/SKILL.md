---
name: write-comparison
description: Write or update an article that helps a law firm choose software for Whitlock's blog, including "11 Best ..." lists, alternatives, "X vs Y", pricing articles and reviews. Use it for any article that describes another company's product.
---

# Write a comparison

Read `writing-voice` and its facts file first. The reader will spend money and may have to explain the choice to a partner. They need to know which tool suits them, what it costs and what it does not do.

We sell one of the products, so the article has to be fair enough that the other companies would accept their own entry.

## Collect the facts first

Make a table with one row per fact before you write any entry. Keep it in your scratch folder.

| Tool | Fact | Exact words on the page | Address | Date read |
| --- | --- | --- | --- | --- |

- Use the maker's own website: product, pricing, security and help pages. A review site is a source only for its own rating.
- For each tool, look for what it is, who it is for, every public price with its billing period, the trial, where it works, its legal content, its security statements and its limits.
- A fact that is not on the maker's site stays out. Write "No public price" when there is none.
- A price from an article, a forum or a competitor is not a price.
- If two pages disagree, use the newer one. If you cannot tell which is newer, leave it out.
- Pages blocked from here can be read through a web search limited to that site. Record that the text came from a search result.
- A title that says 11 needs 11 tools with sourced facts. If you find eight, the title says 8.

## Best software lists

Follow "Layout of a list article" in `docs/articles-plan.md`. Every entry has the same parts in the same order:

1. **Heading.** The number and the name.
2. **Picture** of the maker's website: `[picture harvey]`.
3. **Best for,** in one line.
4. **Two or three short paragraphs.** Say what it is within the first two sentences: "Kira is contract analysis software from Litera." Then follow one job from start to finish, name what sets it apart, and compare it with another tool on the list.
5. **Pros.** Three to five short facts.
6. **Cons.** One to three, each with its effect.
7. **Pricing.** `[price harvey]`, which lists every public plan.
8. **Consider something else if ...** Name the reader who should not choose it.

Use `content/guides/best-ai-for-lawyers.md` as the model. It has the settings at the top and the marks for a numbered entry (`## 2. Harvey`), a picture, pros (`+`), cons (`~`), a price, the product demo (`[demo]`), a quick match (`[match]`) and the list of sources (`[sources]`).

Prices, trials and source links are in `content/tools.json`, once for all articles. In a table, write `{harvey.price}` and `{harvey.trial}`. Never type a price of another company in an article's text when one of these can show it.

The parts stay the same and the prose changes. Open entries in different ways: a situation the reader knows, the main difference, or who it is not for. Read all the first sentences in a row. If three begin "X is a", rewrite two.

| Flat | Better |
| --- | --- |
| Pricing is not transparent. | There is no public price, so plan for a sales call before you can compare it with the others. |
| The tool offers strong contract features. | It compares each lease with your standard form and lists what differs. That helps when a client sends 80 leases based on one template. |
| Limited integrations. | It connects to Voyager. A firm that keeps its files in iManage would upload each lease by hand. |

A con needs a source as much as a pro does. "We found no trial on its website" is a fact. "It has no trial" may be wrong.

After the table of all the tools, the conclusion says which reader should choose which tool and what to try first. It does not repeat the entries.

### Whitlock's entry

- It comes first when Whitlock does the job, and the page says near the top that it is our product. When Whitlock does only part of the job, it comes last and says what is missing.
- It gets real cons, written the same way as the others.
- It has no star rating until it has real reviews.
- Mention Whitlock in its own entry, the table and the conclusion. Leave it out of the other entries.

### Quick Match

Four questions a buyer would answer, such as firm size, type of work, where the work is done and budget. Each answer points to tools whose facts support it. Whitlock is not the result for a job it does not do.

## Other kinds

- **Alternatives.** Start with what the named product does well and who should stay with it. Then give the reasons to change that have a source, such as price or minimum users. Entries follow the list layout.
- **X vs Y.** Give the short answer first: who should choose X and who should choose Y. Compare the same points in the same order, each under its own label ("Harvey vs Legora pricing"). Whitlock gets one short section near the end.
- **Whitlock vs X.** Say which jobs X does better. If there are none, look again.
- **Pricing.** Give the price, or "no public price", in the first sentence. Then each plan, what raises the bill and what to ask on a sales call. Never print an estimate as a price.
- **Review.** Describe features, pricing, pros and cons. Say how you looked at it.

## Fair and legal

- Write "we tested" only when a person on the team used the product. The page adds one line that says Whitlock is our product and where the other facts come from. Do not write it again in the text.
- Never write best, leading, cheaper, safer or more accurate about Whitlock without a sourced comparison in the same section.
- Compare prices only with the same unit and billing period.
- Never copy another company's sentences. Use its name and logo only to identify it.
- Never invent a rating, a review, a customer or a weakness.

## Keep it current

Set `checked` in the article and in `content/tools.json` to when you read the sources. Read every price again after 90 days. Change the date only when you have read them again.

When the draft is complete, run `review-writing`.
