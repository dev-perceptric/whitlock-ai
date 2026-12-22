# Whitlock product roadmap

Written December 22, 2026. The first customer is decided (section 2). The features are still proposals until each one gets a go-ahead.

## 1. The short version

**Vision:** Whitlock reads the whole file and gives the lawyer a first draft they can check, from the first call to the final signature.

**The bet:** win small and mid-size firms that do injury work alongside other cases. Finish the injury path first, because it has a clear start, a clear end and a result you can count in dollars. Build each piece so contract and litigation teams can use it too.

| Stage | What a firm can do when it's done | We move on when |
|---|---|---|
| **1. The complete demand** | Find what's missing, request it, and send a demand with linked exhibits | One firm has checked it on 5 closed cases |
| **2. Offer to settlement** | Track offers, liens and what the client takes home | 3 firms use Whitlock every week |
| **3. New cases start themselves** | Turn a new client's answers into an open case, linked to Clio | Half of pilot firms' new injury cases start in Whitlock |
| **4. The file that keeps up** | See what changed, what's next and which cases are stuck | Firms open Whitlock on most working days |
| **5. Beyond injury** | Use the same tools for lawsuits, contracts and deals | A firm pays for it mainly for other work |

A **proof track** runs next to every stage: real AI switched on, answer quality measured, medical privacy settled, backups tested (section 6).

**Build first:** the missing records finder (1.1).

## 2. Vision and who it's for

### Where the vision comes from

The first plan said: "make Whitlock look and work like Harvey, in Whitlock's own name, logo and colors." That gave us the workspace: threads, Vaults, review tables, workflows, playbooks and Word. Injury work was added later. The two can look like separate products, so this roadmap joins them around one promise: read the file, then draft something a lawyer can check.

### The four jobs

Every item on this roadmap has to make one of these better.

| Job | What it means | Today | Biggest gap |
|---|---|---|---|
| **Read** | Pull facts out of every page, with its source | Medical records, contracts, dockets, scans | Accuracy hasn't been measured on real files |
| **Check** | Find what's missing, wrong or doesn't match | Playbooks, gaps in care, duplicate bills, citation checks | Doesn't notice missing records |
| **Draft** | Write the next document from the facts | Demand letters, redlines, memos, drafting sets | No exhibits, request letters or settlement papers |
| **Follow up** | Watch dates and replies, and say what's next | Key dates, limitations alerts, docket sync | Nothing tracks requests, offers or liens |

### First customer

Decided December 22, 2026: small mixed firms that do injury work come first. The details below are our working picture, and pilots will sharpen them.

- **Firm:** 2 to 25 lawyers in the US, on the plaintiff's side for injury cases, with some contract, business or general litigation work.
- **Daily user:** the paralegal or case manager who builds the file.
- **Buyer:** the owner or managing partner.
- **Tools they keep:** Clio or similar for time, invoices and trust accounts.

Contract and in-house teams come later, in stage 5.

## 3. Where we stand

**Strong today:** cited answers, Vaults, review tables, playbooks and full contract review, tracked changes, Word and Outlook add-ins, medical chronology, bill totals, demand letters, ethical walls, legal holds, guest Spaces, single sign-on and billing. That's a wide product for a small firm.

**Weak today:**

- No firm has used it on real work, and answers with a real AI key are untested.
- The injury path stops halfway. It begins with records already uploaded and ends when the letter is downloaded.
- Medical privacy has no answer yet, and injury firms will ask.
- On phones, the menu fills the first screen.

### What the market says

| What we found | What it means for us |
|---|---|
| AI use among injury lawyers rose [from 37% to 70% in a year](https://www.casepeer.com/blog/ai-adoption-personal-injury-lawyer/), and 70% name trust in accuracy as a concern | Buyers are ready. Proof matters more than another feature |
| EvenUp's care timeline already [flags missing bills and records](https://www.evenuplaw.com/blog/medical-management-ai-communication-agents/) | A missing records finder is expected, so it goes first |
| Supio offers a [case ledger, intake and links that write back to case software](https://www.supio.com/supio-vs-eve) | Stages 1 to 3 are catching up. We need a reason to win beyond them |
| Tavrn reports [AI voice agents that chase providers for records](https://www.tavrn.ai/blog/ai-software-for-personal-injury-practices) | Collecting records is its own business. We track requests and leave the phone calls to others |
| Harvey and Legora now [market to mid-size firms](https://insights.flank.ai/briefings/legal-ai-weekly-october-16-2026.html), with no public small-firm price | Small mixed firms are still open, and a clear price helps |
| More than half of solo and small firms [have no AI policy](https://www.ncbar.org/nc-lawyer/2026-05/by-the-numbers-what-surveys-show-about-law-firm-ai-adoption/) | Helping them use AI safely can be part of the sale |

Most of these figures come from vendors, so treat them as direction.

### Why a firm would pick us

1. **One tool for a mixed practice.** The injury tools we looked at focus on injury cases, so the firm's contracts and business work would need another product.
2. **Every number opens its page.** The firm can check a total, a date or a quote in one click.
3. **A clear price.** Several rivals sell by quote or by demand letter, so a small firm can't tell what it'll pay.
4. **Firm controls at small-firm size.** Walls, holds and guest access come built in.

## 4. How we decide what gets built

1. **Finish a path before starting another.** Half a workflow sends people back to their old tool.
2. **Show the source.** Every fact, total and warning links to its page. If the source can't be found, the app says so.
3. **A person approves anything that leaves the firm.** Whitlock drafts letters and requests, and people send them.
4. **Lawyers own legal judgment.** Whitlock can show a rule with its source and date. It won't decide a deadline, a case value or what a lien is worth.
5. **Build once, use twice.** Each injury feature sits on a shared piece that other teams can use (table below).
6. **Evidence beats guesses.** Pilot firms can reorder this list.

### The shared pieces

This is what keeps injury work and the Harvey-style vision in one product.

| Shared piece | First use | Later use |
|---|---|---|
| **Expected files check** | Missing medical records and bills | Missing closing documents, missing discovery |
| **Requests with due dates** | Records requests to providers | Diligence requests, discovery requests |
| **Linked exhibits** | Demand package | Motions, deal binders |
| **Money ledger with sources** | Bills, payments, liens and offers | Damages in other cases, contract payments |
| **Intake forms** | New injury client | New business client, contract requests |
| **Case brief** | What's next in a case | Deal status, portfolio view |

### Rules for every item

These carry over from the earlier plans.

- New tables have `org_id`, composite foreign keys and forced Row-Level Security.
- New routes go through `route()`, `guestRoute()` or `wordRoute()`. AI routes go on the list in `lib/costly.ts`.
- Tests cover "Firm B gets 404" and "a walled lawyer can't see it".
- Demo mode keeps working without an AI key.
- Holds, retention, firm export and matter export cover new client data.
- AI use counts toward the firm's allowance and shows on the matter.
- Screens use setup wizards in place of pop-up forms, our own dropdowns and controls, and one button with its own animation on each empty screen.

**Size** compares items with each other: **S** is a small addition to something that exists, **M** is a new screen or flow, and **L** is several connected parts, like Demand Studio was.

## 5. The roadmap

### Stage 1: The complete demand

**Goal:** a paralegal takes a folder of records to a demand package that's ready for the lawyer, without leaving Whitlock.

| # | Item | Job | Size | Needs |
|---|---|---|---|---|
| 1.1 | Missing records finder | Check | L | |
| 1.2 | Records requests | Draft, Follow up | M | 1.1 |
| 1.3 | Records read on arrival | Read | S | |
| 1.4 | Paid and written-off amounts | Read, Check | M | |
| 1.5 | Linked exhibits | Draft | L | |
| 1.6 | Letterhead and firm style | Draft | S | |
| 1.7 | Ready-to-send check | Check | M | 1.1, 1.4, 1.5 |

**1.1 Missing records finder**
- **Why:** a missing bill lowers the claim, and a missing visit gives the insurer an argument.
- **What you see:** a "What's missing" list on the case. Each line says what's missing, why Whitlock thinks so, and the page that points to it. For example: "ER visit on March 3 has records but no bill. See page 14."
- **What it looks for:**
  - a visit with no bill, or a bill with no visit
  - a provider named in one record with no records of their own
  - a referral, scan or prescription with no result
  - skipped page numbers in a set of records
  - a gap in care that a record explains
- **What you can do:** request it, mark it as not needed with a reason, or link the file that covers it.
- **How it works:** fixed rules compare the facts already read. AI is used only to find mentions such as referrals, and each mention needs a matching quote.
- **Builds on:** `medical-facts.ts`, `injury-math.ts` and the facts table.
- **Done when:** on a test case with 10 planted gaps, it finds at least 9 and raises no more than 2 false alarms. Reading a new file closes the gaps it fills.
- **Status:** built. See [What's missing](INJURY.md#whats-missing).

**1.2 Records requests**
- **Why:** finding a gap only helps if someone chases it.
- **What you see:** choose one or more gaps and a short wizard prepares one letter per provider: patient, date range, what's needed and where to send it. Each request shows as draft, sent, part received, received or refused.
- **Follow-up:** a due date the firm can change, reminders in the bell and calendar feed, and a drafted second letter when it's late.
- **Good to know:** patients asking for their own records have [a 30-day response rule and a limit on fees](https://www.law.cornell.edu/cfr/text/45/164.524). [A new rule](https://www.govinfo.gov/content/pkg/FR-2026-11-19/html/2026-23429.htm) cuts that to 15 days, and providers must follow it from July 19, 2027. Those fee limits don't cover requests to send records to someone else. The wizard offers both kinds of letter, and a lawyer reviews the wording first.
- **Done when:** three gaps from two providers make two letters, and uploading the reply marks the right request as received.
- **Status:** built. See [Records requests](INJURY.md#records-requests).

**1.3 Records read on arrival**
- **Why:** today a person presses "Read new files", and scans need text recognition first. Both are easy to forget.
- **What you see:** new files in a records Vault are recognized and read by themselves, then the bell says what was found. The firm can turn this off or set a page limit per case.
- **Done when:** a scanned bill dropped in the Vault shows up in the totals with no other clicks, and a file over the limit waits for approval.

**1.4 Paid and written-off amounts**
- **Why:** some states look at what was paid, so the billed total alone can mislead. [Florida limits evidence of settled past bills to the amount paid](https://m.flsenate.gov/statutes/768.0427), and [Texas caps recovery at what was paid or incurred](https://law.justia.com/cases/texas/supreme-court/2011/2001739.html).
- **What you see:** billed, paid, written off and still owed for each provider, each with its source. The lawyer picks which total the letter uses.
- **Done when:** the totals match a hand-checked case to the cent, and a payment that can't be matched to a bill is marked "Check this".

**1.5 Linked exhibits**
- **Why:** AI Demand Pro says it offers [linked exhibits](https://demandpro.ai/product), and an adjuster can check a claim faster with them.
- **What you see:** Whitlock gathers the cited pages, numbers them as exhibits and adds an index. You can reorder them, leave pages out and black out private details for good.
- **Output:** one PDF with working links from each citation to its exhibit page, or a zip with the Word letter and separate exhibits.
- **Done when:** every citation in a 900-page case lands on the right page, and blacked-out text can't be copied or searched.

**1.6 Letterhead and firm style**
- **Why:** firms shouldn't have to reformat each letter.
- **What you see:** upload a letterhead once and choose a past demand as the style guide. New letters follow its order, headings and tone.
- **Done when:** the Word file opens on the firm's letterhead, and no facts from the old demand appear in the new letter.

**1.7 Ready-to-send check**
- **Why:** it's the last look before a letter leaves the firm.
- **What you see:** one page listing open gaps, unchecked facts, changed totals, sections nobody approved, and names or dates that don't agree.
- **Time-limit demands:** [Georgia lists the terms such a demand must contain](https://www.taftlaw.com/news-events/law-bulletins/georgia-legislature-overhauls-holt-demand-statute-in-effort-to-curb-failure-to-settle-litigation-2/), and [Missouri](https://revisor.mo.gov/main/OneSection.aspx?section=537.058) and [California](https://codes.findlaw.com/ca/code-of-civil-procedure/ccp-sect-999-1/) have rules too. Start with these three as checklists that show their source and the date a lawyer last reviewed them.
- **Done when:** a letter with a changed bill total can't be marked ready until someone looks at it.

**We'll know it works when:** a pilot lawyer calls at least 4 of 5 demand packages a good starting point, and the time from last record to first draft drops against the firm's own past cases.

### Stage 2: Offer to settlement

**Goal:** the case stays in Whitlock after the demand goes out, until the client is paid.

| # | Item | Job | Size | Needs |
|---|---|---|---|---|
| 2.1 | Offer tracker | Follow up | M | |
| 2.2 | Offer response drafts | Draft | M | 2.1 |
| 2.3 | Lien and balance tracker | Check, Follow up | L | 1.4 |
| 2.4 | Settlement calculator | Check | M | 2.1, 2.3 |
| 2.5 | Client offer letter and closing papers | Draft | M | 2.4 |
| 2.6 | The firm's own results | Check | M | 2.1 |

**2.1 Offer tracker.** Records each demand, offer and counter with its date, amount, expiry and source email or letter. Expiry dates go to the bell and calendar. *Done when* an offer expiring in 3 days alerts the case team and skips anyone behind a wall.

**2.2 Offer response drafts.** Upload the adjuster's letter and Whitlock lists each argument beside the records that support or weaken it, then drafts a reply. It shows weak points too, because the lawyer needs them before the insurer raises them. *Done when* every answer cites a page or says "nothing found in the file".

**2.3 Lien and balance tracker.** Lists who may need to be repaid: Medicare, Medicaid, health plans and providers. Each has a claimed amount, a final amount, a status and its letters. Medicare needs special care: its [early final amount process](https://www.cms.gov/medicare/coordination-benefits-recovery/beneficiary-services/recovery-process) has strict deadlines, so Whitlock reminds people and links to the source. *Done when* a case can't be marked settled with an open lien unless someone gives a reason.

**2.4 Settlement calculator.** Enter an offer and see fees, costs, liens, bills and what the client receives. Compare offers side by side. The firm enters its fee agreement, and Whitlock only does the arithmetic. *Done when* it matches five closed settlement sheets to the cent.

**2.5 Client offer letter and closing papers.** Drafts a plain-language letter explaining the offer, plus the settlement statement and release checklist, from the firm's own templates. *Done when* the numbers in every paper match the calculator, and changing one marks the others as out of date.

**2.6 The firm's own results.** Shows demand, first offer and final amount across the firm's closed cases, filtered by injury, insurer and state. It respects walls and shows how many cases sit behind each number. *Done when* a filter with fewer than 5 cases says there's too little to compare.

**We'll know it works when:** pilot firms record offers in Whitlock for at least 80% of the demands they send from it.

### Stage 3: New cases start themselves

**Goal:** no retyping. A new client's answers become a case with a plan.

| # | Item | Job | Size | Needs |
|---|---|---|---|---|
| 3.1 | Intake forms | Read | L | |
| 3.2 | Conflict check | Check | M | 3.1 |
| 3.3 | Case review for the lawyer | Read, Draft | M | 3.1 |
| 3.4 | Client Space | Follow up | M | |
| 3.5 | Clio link | Follow up | L | Clio developer account |
| 3.6 | A second case software link | Follow up | L | 3.5, vendor access |

**3.1 Intake forms.** Build a form with a wizard, share a link, and get answers, photos and insurance cards back. It works well on a phone and in Spanish. *Done when* someone finishes on a phone and comes back later without losing answers.

**3.2 Conflict check.** Compares new names with matters, people and companies the firm has handled. A match behind an ethical wall goes to the right admin without showing case details to anyone else. *Done when* spelling variants and maiden names are caught in a test list.

**3.3 Case review for the lawyer.** One page with what happened, injuries, insurance, dates that matter and what's missing. The lawyer accepts, declines or asks for more. Declining drafts a polite letter that a lawyer approves. Whitlock gives no score for whether a case is good. *Done when* accepting creates the matter, Vault, team and first records requests.

**3.4 Client Space.** Clients see simple progress, upload documents and sign off on requests through the guest Spaces we already have. The firm chooses what's shown. *Done when* a client can upload a bill from a phone and it lands in the records Vault for review.

**3.5 Clio link.** Clio has [public developer documentation](https://docs.developers.clio.com/), so it's the practical first link. Bring in contacts, matters and documents, then send back finished drafts and key dates. *Done when* a new Clio matter appears in Whitlock with its files, and nothing is ever overwritten without asking.

**3.6 A second case software link.** Pick CasePeer, Filevine or MyCase based on what pilot firms use. Access differs: [one vendor's comparison](https://unified.to/blog/12_legal_practice_management_apis_to_integrate_with_in_2026_clio_mycase_filevine_and_unified_legal_apis) says MyCase gives out access through its support team. *Done when* one pilot firm uses it for a month without double entry.

**We'll know it works when:** half of new injury cases at pilot firms start from an intake form or the case software link.

### Stage 4: The file that keeps up

**Goal:** Whitlock tells people what changed and what's next. This is where we can be better than the tools we're catching up with.

| # | Item | Job | Size | Needs |
|---|---|---|---|---|
| 4.1 | Living case brief | Read, Follow up | L | Stage 1 |
| 4.2 | Next steps with drafts ready | Draft, Follow up | L | 4.1 |
| 4.3 | Email into the file | Read | M | Outlook add-in |
| 4.4 | Case board | Follow up | M | 4.1 |
| 4.5 | Conflicts in the evidence | Check | M | |
| 4.6 | Ask across cases | Read | M | |
| 4.7 | Phone use done well | All | M | |

**4.1 Living case brief.** One cited page per matter: story, people, money, dates and open questions. When a file arrives, the brief marks what changed and which drafts are now out of date. A person's edits are never overwritten. *Done when* a new bill updates the total, flags the demand letter and shows its source.

**4.2 Next steps with drafts ready.** Suggests the next few actions, each with its reason and a draft: "The records request to City Clinic is 9 days late. Here's a follow-up." People approve, edit or dismiss, and dismissed ideas stay away. *Done when* pilot users accept at least half of suggestions.

**4.3 Email into the file.** Builds on inbox triage: attachments go to the right matter, and offers, records and dates become suggestions to confirm. *Done when* an emailed offer can be added to the tracker in one click.

**4.4 Case board.** Every case by stage, with days since last activity and what's blocking it. Works for deals and lawsuits as well. *Done when* a partner can see stuck cases without asking anyone.

**4.5 Conflicts in the evidence.** Finds places where records, statements and testimony disagree, and puts both quotes side by side. *Done when* a test file with 10 planted conflicts gets at least 8 found.

**4.6 Ask across cases.** "Which open cases have an offer expiring this month?" or "Where have we dealt with this insurer?" Answers come from cases the person is allowed to see. *Done when* a walled lawyer gets no hint that the walled case exists.

**4.7 Phone use done well.** Approve a draft, read the brief, add a photo and answer an alert. The menu fix itself is on the proof track because it can't wait this long. *Done when* those four jobs work on a small phone without zooming.

**We'll know it works when:** the median pilot user opens Whitlock on at least 3 working days a week.

### Stage 5: Beyond injury

**Goal:** the same shared pieces serve the rest of the firm, which brings us back to the original vision.

| # | Item | Builds on | Size |
|---|---|---|---|
| 5.1 | **Lawsuit pack.** Draft discovery requests and answers, deposition outlines and testimony summaries from the file | Facts, 4.5 | L |
| 5.2 | **Motion exhibits.** Exhibit lists and linked binders for court | 1.5 | M |
| 5.3 | **State statutes.** Search and cite state law | A chosen data source | M |
| 5.4 | **Diligence requests.** Track what the other side has sent and what's missing | 1.1, 1.2 | M |
| 5.5 | **Contract desk.** Someone in the business asks for a contract through a form, and gets a first draft or review | 3.1, playbooks | M |
| 5.6 | **After signing.** Drafted notices for renewals and other key dates | Contract tracking | S |
| 5.7 | **Practice packs.** Ready-made forms, workflows and playbooks, starting with employment and business disputes | Library | M each |
| 5.8 | **Larger firm needs.** EU hosting, iManage and NetDocuments approval | When a buyer asks | L |

Pick the first two from what pilot firms ask for. If they give no signal, start with 5.1, since injury cases that don't settle go to court.

**We'll know it works when:** a third of active matters at paying firms are outside injury work.

## 6. The proof track

This runs beside the features. Legal ethics guidance expects lawyers to [understand AI tools and check their work](https://www.lawnext.com/2024/07/in-first-ethics-ruling-on-gen-ai-aba-says-lawyers-must-have-reasonable-understanding-of-the-technology-but-need-not-become-experts.html), so proof is part of the product.

| # | Item | Size | Must be done before | Done when |
|---|---|---|---|---|
| P1 | **Real AI on the live site** | S | Any pilot | Chat, records reading, a demand, a review and a redline all give real answers with working citations |
| P2 | **Quality tests** | L | Stage 1 ends | A fixed set of cases runs before each release and blocks one that gets worse |
| P3 | **Medical privacy** | M | Any real medical record | A lawyer has said what applies, and the needed agreements are signed |
| P4 | **Backups and restore** | S | Any real client file | A practice restore has worked on a copy, and its date is written down |
| P5 | **Phone menu** | S | Any pilot | The menu opens and closes, and the page shows first |
| P6 | **Pilot program** | M | Stage 2 starts | 3 firms signed up, each with a weekly call |
| P7 | **Prices and terms** | M | First paid firm | Prices are final, and a lawyer has reviewed the terms, privacy policy and data agreement |
| P8 | **SOC 2** | L | Larger firms | The report can be shared. The audit window alone is often 3 to 6 months |
| P9 | **AI use guide for firms** | S | Stage 2 ends | A firm can download a starter AI policy and see who checked each draft |

### P2: what we'd measure

Start with 10 made-up cases where every right answer is known, then add 5 to 10 closed cases with names removed.

| Measure | First target |
|---|---|
| Quotes that match their page | 100%. Anything else is marked "Check this" |
| Bills found | 98% or more |
| Bill total compared with a hand count | Exact, or marked for checking |
| Visits found | 95% or more |
| Made-up facts in a demand letter | 0 |
| Lawyer says the draft is a good starting point | 4 out of 5 drafts |

These targets are starting guesses. The first run will show whether they're realistic.

### P3: a problem to solve early

- Anthropic's medical privacy agreement needs [a signed agreement and a specially set up account](https://support.claude.com/en/articles/8114513-business-associate-agreements-baa-for-commercial-customers). It leaves out some features, and beta features are generally excluded unless listed.
- **Our AI calls use a beta feature** almost everywhere: the automatic fallback to another model (`FALLBACK_BETA` in `lib/ai.ts`). I didn't see it on the covered list, so assume it has to be switched off for medical records until Anthropic confirms.
- The way we send images and our own tools wasn't addressed on the pages I read, so ask about both.
- The same question applies to every company that would hold records: hosting, file storage, search and error tracking.
- Ask a lawyer whether HIPAA applies at all when a firm gets records through its own client. Firms will still expect a clear answer.

## 7. Price and cost

Current prices are placeholders: $39, $89 and $169 per person a month.

**Estimated AI cost** (list prices in `lib/ai-price.ts`, 600 tokens a page, one word written for about every ten read):

| | Tokens | AI cost |
|---|---|---|
| Read a 900-page case once | About 594,000 | About $3.25 |
| Full Starter allowance, per person | 500,000 | About $2.75 |
| Full Team allowance, per person | 2,000,000 | About $11 |
| Full Firm allowance, per person | 5,000,000 | About $27 |

What stands out:

- **One big case doesn't fit in a one-person Starter plan,** though it costs us only a few dollars. That would be a bad first week for a new firm.
- **Reused text counts in full** toward the allowance but costs us far less.
- Checking, redrafting and questions add to these figures. P1 will give real numbers.

**Suggested test with pilots:** keep the price per person, and include a number of injury cases a month in place of a token count people can't picture. AI Demand Pro is reported to charge [$200 to $600 per demand](https://www.tavrn.ai/blog/best-ai-demand-letter-service), so there's room for a fair price per extra case.

## 8. What we won't build

| Idea | Why it can wait | We'd look again if |
|---|---|---|
| Time tracking, invoices, trust accounts | Clio and others do this well, and trust accounts carry real risk | Several paying firms ask and won't use a link |
| "What is this case worth?" | We have no verdict data, and a wrong number could hurt a client | We license good data and lawyers can check it |
| AI phone and text agents | It's a separate product with consent rules of its own | Request tracking shows calls are the main delay |
| Collecting records from providers | Specialist companies do it already | A partner offers a simple link |
| Our own case law library | Free public sources cover court opinions and federal law for now | Research becomes the top request |
| Phone apps from the app stores | The website can cover the main phone jobs | Firms use the phone site every day |
| Choice of AI companies | More to test, and more privacy agreements to sign | A buyer requires it |

## 9. Decisions needed from you

| # | Decision | My suggestion | What it holds up |
|---|---|---|---|
| D1 | First customer | **Decided:** small mixed firms with injury work | Nothing now. The stage order stands |
| D2 | AI key for the live site | Add it now | P1, P2 and every pilot |
| D3 | Lawyer for medical privacy and terms | Book one before the first pilot | P3, P7 |
| D4 | First 3 pilot firms | Start with people you know, and ask for 5 closed cases each | P6 and the end of stage 1 |
| D5 | How to charge for injury cases | Test a number of cases per plan | P7 |
| D6 | When to start SOC 2 | When the first pilot firm is ready to pay | P8 |
| D7 | State law source | Wait until stage 5 | 5.3 |

## 10. Order and timing

Features have come together fast: the code so far was committed over a few days in December. The calendar will depend on things outside the code, such as pilot firms, privacy agreements and the SOC 2 audit window. That's why stages end on evidence and have no dates.

**First 10 steps**

1. P1, real AI on, once the key is ready
2. P5, phone menu
3. P4, practice restore
4. 1.1, missing records finder
5. 1.2, records requests
6. P2, first 10 made-up test cases
7. 1.3 and 1.4, reading on arrival and paid amounts
8. 1.5 and 1.6, exhibits and letterhead
9. 1.7, ready-to-send check
10. Five closed cases with the first pilot firm, once P3 is settled

1.1 can start today with made-up cases, so it doesn't have to wait for the key. P3 and finding pilot firms should start now too, because both depend on other people.

### How we'll keep score

**Main number:** drafts a lawyer approved and used, per firm, per week. It goes up only when the reading, checking and drafting all worked.

| Also watch | Healthy sign |
|---|---|
| Firms active each week | Growing, with none silent for two weeks |
| Time from last record to first draft | Falling against the firm's own history |
| Facts people corrected | Falling with each release |
| AI cost per case | Under 10% of what the firm pays |

### Risks

| Risk | What we'd do |
|---|---|
| A wrong number or made-up fact reaches an insurer | Quote matching, P2 tests, the ready-to-send check and approval by a person |
| Specialists stay ahead on injury work | Compete on mixed practices and clear prices. Don't chase every feature |
| Two directions stretch the product | Shared pieces only. No contract-only features before stage 5 |
| Privacy agreements take too long | Pilot with made-up or name-removed cases that a lawyer has cleared |
| State rules change | Show source and review date, and hide a checklist that's overdue for review |
| No firm uses it weekly | Stop at stage 1, watch people work, and fix that first |

### When to change this plan

- Two pilot firms ask for the same thing that isn't here: move it up.
- Quality misses its targets twice: pause new features and fix reading first.
- Pilots use contracts more than injury tools: start stage 5 early.

Review it at the end of each stage.

## Sources

Read directly: [CasePeer on AI use](https://www.casepeer.com/blog/ai-adoption-personal-injury-lawyer/), [EvenUp Medical Management](https://www.evenuplaw.com/blog/medical-management-ai-communication-agents/), [Supio compared with Eve](https://www.supio.com/supio-vs-eve), [North Carolina Bar on AI surveys](https://www.ncbar.org/nc-lawyer/2026-05/by-the-numbers-what-surveys-show-about-law-firm-ai-adoption/), [Tavrn on injury software](https://www.tavrn.ai/blog/ai-software-for-personal-injury-practices), [Anthropic on medical privacy agreements](https://support.claude.com/en/articles/8114513-business-associate-agreements-baa-for-commercial-customers), [Anthropic on data retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention).

The other links came from search summaries and weren't read in full. That includes every state rule here, so a lawyer should check those before we build on them.

Also used: the earlier plans in this folder, and the code as of December 22, 2026.
