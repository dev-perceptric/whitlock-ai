# Whitlock for Word

The add-in opens Whitlock in a panel next to the document in Word. People can:

- **Ask** about the selected text or the whole document, and also search a Vault. Answers cite their sources.
- **Edit**: describe the change. Whitlock suggests edits, then puts them into the document as
  tracked changes, each with its reason as a comment. Accept or reject them in Word (Review tab).
- **Draft**: write a clause and insert it at the cursor.
- Long documents: Edit, Playbook and Review read the whole document (Playbook and Review say so if a very
  long one doesn't fit). Ask and Draft read the first 150,000 characters and say when text was left out.
- Use the firm's **Library prompts** in Ask and Draft.

It needs Word 2021 or later, Word for Microsoft 365 (Windows or Mac), or Word for the web.

## Manifest

The manifest is served by the app at:

```
https://app.askwhitlock.com/word/manifest.xml
```

Its URLs come from `APP_URL`, so set that to the public address before handing it out.

## Sideload for one person (pilots)

**Word for the web:** open a document, then Home → Add-ins → More add-ins → My add-ins →
Upload My Add-in, and pick the downloaded `whitlock-word-manifest.xml`.

**Word on Windows:** put the manifest in a shared network folder, add that folder under
File → Options → Trust Center → Trust Center Settings → Trusted Add-in Catalogs (check "Show in Menu"),
restart Word, then Home → Add-ins → Shared Folder → Whitlock.

**Word on Mac:** copy the manifest to
`~/Library/Containers/com.microsoft.Word/Data/Documents/wef/` (make the folder if needed),
restart Word, then Home → Add-ins → Whitlock.

## Deploy for a whole firm

A Microsoft 365 admin can deploy it to everyone: Microsoft 365 admin center → Settings →
Integrated apps → Upload custom apps → "Provide link to manifest file" → paste the manifest URL.

## Sign-in

The panel signs in through a small Office window using the person's normal Whitlock account.
It gets a token that lasts 12 hours. Signing out in the panel ends it at once, and so does
removing the person from the firm. Only a hash of the token is stored (table `addin_tokens`).
Ethical walls apply as in the web app: walled Vaults are not listed and cannot be searched.

## Listing on Microsoft AppSource

Needs a Microsoft Partner Center account. Submit the same manifest after the pilot,
with a privacy policy URL, support URL and screenshots.
