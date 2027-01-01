# Whitlock for Outlook

The add-in opens Whitlock in a panel next to an email in Outlook. People can:

- **Save** the email to a matter's Vault. Each attachment becomes its own file, linked to the email.
  An email with 3 attachments makes 4 linked files.
- **Ask** about the thread and its attachments, with the matter's Vault searched too. Answers cite their sources.
  An attachment Whitlock can't read, such as a scan, is named above the answer and the draft reply.
- **Reply**: Whitlock drafts a reply. "Open in reply window" opens Outlook's own reply with the draft in it.
- **Review** an attached contract: the same full review as in Word (playbook, risks, proofread).
  "Reply with issues list attached" opens a reply with the Word issues list attached.

It works in Outlook on the web, new Outlook for Windows, classic Outlook for Windows and Outlook for Mac
(Mailbox requirement set 1.8 or later).

## Manifest

```
https://app.askwhitlock.com/outlook/manifest.xml
```

Its URLs come from `APP_URL`. It asks only for `ReadItem`: it reads the open email and cannot change or send mail.

## Sideload for one person (pilots)

**Outlook on the web or new Outlook:** go to https://aka.ms/olksideload, then My add-ins →
Custom Addins → Add a custom add-in → Add from file, and pick `whitlock-outlook-manifest.xml`.

**Classic Outlook (Windows or Mac):** Get Add-ins → My add-ins → Custom add-ins → Add from file.

Open an email, then choose Whitlock in the ribbon (or the Apps button on the web).

## Deploy for a whole firm

Microsoft 365 admin center → Settings → Integrated apps → Upload custom apps →
"Provide link to manifest file" → paste the manifest URL.

## Sign-in and safety

The panel uses the same sign-in as the Word add-in (12-hour token, ended at once by signing out
or removing the person). The firm's "Office add-ins" switch in Settings turns both off.

The issues list is attached through a random link that works for one hour (table `outlook_links`,
only the hash is stored). Outlook fetches it once to attach the file.

## Inbox triage

People who connect Microsoft 365 (Settings → Connections) get a daily list of new email that needs
action, grouped by matter, on the **Inbox** page. Deadlines in those emails show on **Key dates**.

- The `inbox-triage` job runs once a day. "Check now" on the Inbox page runs it for one person.
- It reads only the inbox, only email received since the last run (the first run reads the last day),
  and keeps only the subject, sender, the action and the deadline. Email bodies are not stored.
- It needs the `Mail.Read` permission on the Microsoft app (see [CONNECTORS.md](CONNECTORS.md)).
  If a person connected before that was added, the Inbox page asks them to connect again.
- Matters behind an ethical wall are never shown to a walled person.
