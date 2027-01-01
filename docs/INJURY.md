# Personal injury cases

Tools for plaintiff injury work: case details, a medical chronology, bill totals, limitations dates, records requests and demand letters.

## Starting a case

- When you make a matter, choose "Personal injury" as its type. On a matter you already have, choose
  "Add injury case details".
- The matter page then shows an "Injury case" card: what happened, the date of loss, state, insurer,
  claim number, policy limit and limitations date.
- Each case has one records Vault. A new case gets its own, open to the matter's team. Everyone
  who can open that Vault can see the case. A person behind the matter's ethical wall can't.
- The records Vault can't be moved to another matter, because that would hide the case from the team.

- Editing the details saves only what you changed. If someone else changed them after you opened the
  form, your save is refused and you're asked to refresh first.

## Reading the records

- Add the medical records and bills to the records Vault, then choose "Read new files". The card shows
  roughly how much of the firm's monthly AI allowance the read will use.
- Whitlock pulls out visits, injuries and bills. Each one has its date, provider, quote and page.
- A fact is marked "Check this" when its quote can't be found on the page, or when its date or amount
  doesn't match the words in the file. Open the source, fix the fact if needed, and save it to clear the mark.
- These checks run when a file is read. Files read before a check was added aren't checked again on their own.
- Facts you add or change are kept when a file is read again. If a new version no longer has the words
  of one, or the new read finds something close to it, that fact is marked "Check this".
- If the AI can't read some pages, the chronology gets a note with the page numbers. If it can't read a
  whole file, the card names the file and the others are still read.
- A file that needs more AI tokens than the firm has left this month isn't started.
- Scanned pages need text on them. A page with no text can't be read, so run text recognition (OCR) first.
  A file with no text at all is named on the card and stays on the list of files to read.
- If the server restarts during a read, the read goes on with the files that are left. If it can't, the
  card says it stopped and you can start it again.

## Specials and gaps

- "Specials" adds up the amounts billed, by provider. It does not know what was paid or written off.
- Bills dated before the date of loss are left out of the total and the demand letter. They're listed
  under the total with the reason, and "Count it" adds one on purpose.
- Bills with no date count. The card and the demand letter's checks say how many there are, so you can
  make sure none came before the date of loss.
- Bills with the same provider, date and amount are marked as possible duplicates. They all count
  until someone chooses "Leave out". "Keep both" removes the mark.
- A bill that equals the charges next to it is marked "Check this", because it may be their total. It
  counts until someone chooses "Leave out" next to it in the records Vault's facts.
- "Gaps in care" lists breaks of more than 30 days between visits after the date of loss.

## Limitations dates

- A person enters the limitations date. Whitlock does not work it out, because the rules differ by
  state and by type of claim.
- The days left are counted from today's date where you are.
- The matter's team is alerted 180, 90, 30 and 7 days before. If the team is empty, the alert goes to
  whoever added the case, then to the firm's admins.
- The date shows on Key dates and in each person's calendar link. An overdue date stays in view.
- "Mark suit filed" stops the alerts. So does moving the case to Settled or closing the matter.

## What's missing

The "What's missing" tab lists records your file points to and doesn't hold. Each line says why
Whitlock thinks so and links to the page. It looks for:

- a visit with no bill, or a bill with no record of the visit
- a provider that another record names, with no records of their own
- a referral nobody followed up, a scan or test with no result, or a prescription with no pharmacy record
- page numbers that skip, such as page 3 of 9 followed by page 6 of 9
- care somewhere else during a gap in treatment

To close a line, press "Settle". You can pick the file that covers it, ask the provider for it, or say why it isn't needed.
Your answer is saved with your name and the date, and "Put back" undoes it. When you read a new file,
the lines it fills close on their own.

How it works: while reading a file, the AI notes clues such as referrals and the dates a bill covers.
A clue counts only if its exact words are in the file. Fixed rules then compare the clues with the
visits and bills, so the same records always give the same list. Care from before the date of loss is
left out, so it helps to fill that date in first. A health plan's list of claims doesn't count as a
provider's bill, so you'll still see a line when their own bill is missing.

It's easy to read an empty list as "complete". It only means nothing in the file points to
something else, so please still ask your client who they saw.

Files read before this list existed show as files to read. Read them again to include them.

## Records requests

Press "Request records" to ask for what's missing. A setup wizard asks which records you want, who is
asking, the patient's details, and where each letter goes. Whitlock then writes one letter per
provider. Anything you left blank shows as a highlighted note like `[ADD: date of birth]`.

There are two kinds of letter, because different HIPAA rules apply:

- **Your firm asks, with a signed authorization.** HIPAA sets no time limit for these, so the letter
  asks for a reply in 30 days. Remember to enclose the authorization.
- **Your client asks for their own records.** The provider has 30 days to act, and can only charge for
  copying, supplies and postage. The limit drops to 15 days on July 19, 2027, and letters sent from
  that day use it. The copy goes to your client, so the reply address is theirs.

Whitlock never sends a letter. Please have a lawyer read it, download it for Word, and mail or fax it.
Then press "Mark as sent", so Whitlock can keep track:

- Each request shows as draft, sent, part received, received or refused. Late ones come first.
- The team gets a reminder a week before the reply is due, and one more when it's late. The due date is
  yours to change. It also shows on Key dates and in the calendar link, which name only the matter.
- When the reply arrives, add it to the records Vault and read it. Whitlock marks what came in, and you
  can tick anything it missed.
- When a request is late, a second letter is ready. It asks only for what's still to come.
- A sent letter is kept as it was. If it had a blank, "Add missing details" fills it in for the second one.

It's easy to press "Mark as sent" too soon. "It wasn't sent" puts the letter back to a draft.

## Demand letters

- "Start the demand letter" opens five sections: liability, treatment, medical specials, pain and
  suffering, and the demand.
- Each draft uses only the case details and the facts, and cites them. Click a citation to see the
  quote on its page. If the file has changed since, you see the quote as it was cited.
- The table of bills and its total are worked out in code, so they always match the Specials tab at
  the time of the draft. Redraft that section if the bills change.
- Anything missing appears as a note like `[CONFIRM: wage loss]` for you to fill in.
- Ask for a more persuasive or shorter version, ask for a change in your own words, or edit the text.
  "Undo" brings back the last version and its approval.
- If two people change a section at once, the second is told, and their text stays on screen.
- "Check before sending" lists what still needs a look. It never blocks the download.
- Download the letter with citations and a list of sources, or as a plain copy.

Please have a lawyer read every letter before it goes out.

## Without an AI key

Demo mode reads dates, visits and dollar amounts with simple rules, and drafts from templates. It finds
missing records only when they're worded plainly, such as "referred to neurology".

## Holds, retention and export

- A legal hold stops injury cases, records requests and letters from being deleted, along with the rest of the matter.
- The retention rule deletes them when it clears a closed matter.
- The firm export holds `injury cases.csv`, `missing records.csv`, `records requests.csv`,
  `facts.csv`, and one file per letter in `demand letters/` and `request letters/`.
