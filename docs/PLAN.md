# Whitlock plan

## What the MVP has

- Sign up creates a firm. Firms are separated by Postgres Row-Level Security.
- Roles: owner, admin, member. Admins add members with a temporary password.
- Chat, with or without a Vault. Vault answers cite file and page.
- Vaults with PDF, DOCX, TXT and MD upload, text per page, and a page view that highlights the quoted text.
- Review tables: one question per column, one file per row, answer + quote + page, CSV export.
- Workflows: four starter templates per firm, an editor for steps, and runs on a Vault file or pasted text.
- Audit log of key actions.
- Demo mode when no AI key is set.

## Choices made

- **Own document store.** Paperless-ngx is built for one household or office, with no firms inside it. Whitlock keeps files and text in its own tables so every row carries `org_id`.
- **Mike as a reference.** Mike is built for one firm. Its official code is now MIT (see `THIRD_PARTY_NOTICES.md`). Whitlock borrows ideas (review tables, cited answers) and has its own code.
- **One model call per cell or step.** Simple to reason about and easy to retry.
- **Postgres for everything.** Full-text search instead of a vector database for now.

## Next steps, in order

1. **Login safety**: rate limit sign-in, password reset by email, invite links in place of temporary passwords.
2. **File storage**: move `lib/storage.ts` to S3 or R2, with one prefix per firm.
3. **OCR for scans**: send PDFs with no text layer to an OCR or parsing service (for example Reducto), then store text per page as now.
4. **Background jobs**: move review table runs and workflow runs to a job queue so they survive restarts and can run for hours.
5. **Better search**: add embeddings next to full-text search for large Vaults.
6. **Matters and ethical walls**: group Vaults and chats by matter, and limit who can see each matter.
7. **Guests**: let a client or co-counsel see one matter only.
8. **Billing**: plans per firm, seats, usage limits.
9. **Deploy**: a `render.yaml` with web service, Postgres and a persistent disk.
