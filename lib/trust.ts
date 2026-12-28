// Content for the public trust page and its downloads. DRAFTS: have a lawyer review the DPA before firms sign it.

import type { FigureName } from "./hairline/figures";

export const SUBPROCESSORS: { name: string; purpose: string; data: string; location: string }[] = [
  { name: "Anthropic", purpose: "AI answers", data: "Questions and passages from files, per request. Not used for training.", location: "United States" },
  { name: "OVH Cloud", purpose: "Server, database, backups and file storage", data: "All stored firm data", location: "Region chosen at setup" },
  { name: "Cloudflare (if R2 storage is used)", purpose: "File storage", data: "Stored files", location: "Region chosen at setup" },
  { name: "Amazon Web Services", purpose: "Email: invites, sign-in codes, notices", data: "Names and email addresses", location: "United States" },
  { name: "Stripe", purpose: "Billing", data: "Billing contact and payment card (Whitlock never sees card numbers)", location: "United States" },
  { name: "Voyage AI (if search by meaning is used)", purpose: "Finding relevant passages", data: "Passages from files and search questions", location: "United States" },
  { name: "Nango (if a connected app is used)", purpose: "Connections to Box, Dropbox, OneDrive (personal), Notion, Confluence and Slack", data: "Sign-in tokens, and the files and search results that pass through", location: "Per provider" },
  { name: "Error tracking service (if used)", purpose: "Reports of software errors", data: "Technical details only. No file content, questions or error messages.", location: "Per provider" },
  { name: "Google, Microsoft", purpose: "Sign-in and file import, only when a firm turns them on", data: "Sign-in identity, files a person picks, and new Microsoft 365 email for inbox triage", location: "Per provider" },
];

export const SECURITY_POINTS: { title: string; text: string; figure: FigureName }[] = [
  { title: "Separation of firm data", figure: "settle", text: "Row-Level Security in the database keeps each firm's data separate. Automated tests verify this on every change." },
  { title: "Encryption", figure: "vault", text: "HTTPS for all traffic. Sign-in secrets and connected-account tokens are encrypted with AES-256-GCM. Passwords are hashed with bcrypt." },
  { title: "Sign-in", figure: "badge", text: "Two-step sign-in, Google and Microsoft sign-in, SAML single sign-on and SCIM are supported. Firms can require two-step sign-in or SSO." },
  { title: "Ethical walls and access", figure: "padlock", text: "Access is managed through roles, Vault sharing and ethical walls. An ethical wall can exclude any person from a matter, including administrators." },
  { title: "Audit log", figure: "transcript", text: "Sign-ins, file actions, shares and setting changes are logged and kept for at least 7 years. Logs can be searched and exported." },
  { title: "Data controls", figure: "drawer", text: "Firms can apply legal holds and retention rules, and export all data at any time. Data is deleted 30 days after a firm closes." },
  { title: "AI use", figure: "prompt", text: "Whitlock uses Anthropic's API. Your content is not used to train AI models. Firms can use their own Anthropic key, including one under a zero data retention agreement." },
  { title: "Secure development", figure: "sieve", text: "Every change undergoes a dependency audit, secret scanning, static code scanning and automated testing. A Content Security Policy applies to every page." },
];

export const DPA_MARKDOWN = `# Data Processing Agreement

DRAFT TEMPLATE. Have counsel review before signing.

This Data Processing Agreement ("DPA") is part of the agreement ("Agreement") between the customer named in the order form ("Customer") and Perceptric LLC, the provider of Whitlock ("Processor"). It applies when Processor processes Personal Data for Customer through Whitlock.

## 1. Definitions

"Personal Data", "Processing", "Controller", "Processor" and "Data Subject" have the meanings given in the applicable data protection law, including the GDPR, the UK GDPR, PIPEDA and US state privacy laws where they apply. "Customer Data" means all content Customer and its users upload to or create in Whitlock.

## 2. Roles and instructions

Customer is the Controller and Processor is the Processor of Customer Data. Processor processes Customer Data only to provide Whitlock under the Agreement and Customer's documented instructions, which are the Agreement, this DPA and Customer's use of Whitlock's settings.

## 3. Confidentiality

Processor ensures that every person who can access Customer Data is bound by confidentiality. Processor staff access Customer Data only to provide support Customer asked for, to keep the service secure, or when the law requires it, and such access is logged.

## 4. Security

Processor keeps the technical and organizational measures described in Annex 2, and may improve them over time without lowering the overall level of protection.

## 5. Subprocessors

Customer authorizes the subprocessors listed at https://app.askwhitlock.com/trust. Processor will give at least 30 days' notice of a new subprocessor by updating that page and emailing Customer's owner. Customer may object on reasonable data protection grounds; if the parties cannot resolve the objection, Customer may end the affected service and receive a refund of prepaid fees for it. Processor binds each subprocessor to data protection terms at least as protective as this DPA and remains responsible for them.

## 6. AI processing

Processor sends to its AI subprocessor only the content needed for each request. Processor's agreement with that subprocessor does not allow Customer Data to be used to train models.

## 7. Data Subject requests

Taking into account the nature of the processing, Processor helps Customer answer Data Subject requests, mainly through Whitlock's export, deletion and admin features. Processor forwards any request it receives directly to Customer.

## 8. Personal Data breach

Processor will tell Customer without undue delay, and in any case within 72 hours, after becoming aware of a Personal Data breach affecting Customer Data, and will give the information Customer reasonably needs to meet its own duties.

## 9. Audits

Processor will make available the information reasonably needed to show compliance with this DPA, including its security documentation and, when available, third-party audit reports. Further audits may be arranged once a year with 30 days' notice, at Customer's cost, under confidentiality.

## 10. International transfers

Where Customer Data moves to a country without an adequacy decision, the parties rely on the Standard Contractual Clauses (Module 2 or 3 as fitting) or another lawful transfer tool, which are incorporated by reference.

## 11. Return and deletion

Customer can export all Customer Data at any time. When the Agreement ends, or when Customer closes its firm in Whitlock, Processor deletes Customer Data within 30 days, and backups expire within a further 30 days, unless the law requires keeping it.

## 12. Order of precedence

If this DPA conflicts with the Agreement about the processing of Personal Data, this DPA controls.

## Annex 1: Details of processing

- Subject matter and duration: providing Whitlock for the term of the Agreement.
- Nature and purpose: storing, searching, analyzing and drafting from Customer Data at Customer's direction.
- Types of Personal Data: names, work contact details, account and usage records, and any Personal Data inside documents Customer uploads.
- Data Subjects: Customer's users and guests, and people named in Customer's documents.
- Special categories: only as present in documents Customer chooses to upload.

## Annex 2: Security measures

- Encryption in transit (HTTPS) and of secrets at rest (AES-256-GCM); hashed passwords and tokens.
- Separation of each customer's data by database Row-Level Security.
- Role-based access, ethical walls, two-step sign-in, single sign-on and SCIM.
- Audit logging kept at least 7 years; legal hold and retention controls.
- Daily backups kept 30 days.
- Security checks on every code change; Content Security Policy; rate limits; error tracking without customer content.
- Production access limited to named staff using SSH keys.
`;

export const QUESTIONNAIRE: [string, string, string][] = [
  ["Company", "What does the service do?", "Whitlock is an AI workspace for law firms: chat over firm documents, Vaults, review tables, workflows, Spaces for clients, and a Word add-in."],
  ["Company", "Who is the provider?", "Perceptric LLC."],
  ["Hosting", "Where is data hosted?", "On an OVH Cloud server with S3-compatible object storage, in the region chosen at setup."],
  ["Hosting", "Is customer data kept apart from other customers?", "Yes. Database Row-Level Security separates every firm's rows, and the app connects as a user that cannot skip it. Automated tests check this on every change."],
  ["Encryption", "Is data encrypted in transit?", "Yes. HTTPS (TLS 1.2 or newer) for all traffic."],
  ["Encryption", "Is data encrypted at rest?", "Secrets (connected-account tokens, two-step secrets) are encrypted by the app with AES-256-GCM. Object storage encrypts files on the provider's side. [confirm disk encryption for the database server]"],
  ["Encryption", "How are passwords stored?", "bcrypt hashes. Session and reset tokens are stored only as SHA-256 hashes."],
  ["Identity", "Is multi-factor authentication supported?", "Yes. TOTP two-step sign-in for every user, and firms can require it."],
  ["Identity", "Is single sign-on supported?", "Yes. Google, Microsoft and SAML 2.0, with SCIM 2.0 for provisioning. Firms can require SSO."],
  ["Identity", "Can admins control sessions?", "Yes. Firms set session length and idle timeout, and admins can sign a person out of every device."],
  ["Access", "What roles exist?", "Owner, admin and member, plus Vault sharing and ethical walls that block people from a matter, admins included. Outside guests only see what is shared in a Space."],
  ["Access", "Who at the provider can access customer data?", "Only named staff, by SSH key, to fix a problem the customer reported or when the law requires it. Such access is logged."],
  ["Logging", "Is there an audit log?", "Yes. Sign-ins, file actions, shares, setting changes and AI actions are logged, kept at least 7 years, and can be searched and exported to CSV by admins."],
  ["Data", "Can the customer export its data?", "Yes. Owners can export everything at any time: all files with versions, threads, review tables and the audit log, as one zip."],
  ["Data", "How is data deleted?", "Admins can delete items. Retention rules can delete a closed matter's work after a set number of days. When a firm closes, all data is deleted after 30 days and backups expire within a further 30 days."],
  ["Data", "Is legal hold supported?", "Yes. A matter on legal hold cannot have anything deleted, by people or by retention rules."],
  ["Backups", "How are backups made?", "Nightly database dumps, copied to object storage and kept 30 days."],
  ["AI", "Which AI provider is used?", "Anthropic, through its commercial API."],
  ["AI", "Is customer data used to train AI models?", "No. Anthropic's commercial terms do not allow API data to be used for training."],
  ["AI", "Can the firm use its own AI account?", "Yes. The firm owner can add the firm's own Anthropic API key in Settings. AI then runs on the firm's Anthropic account, Anthropic bills the firm directly, and the key is stored encrypted and never shown again."],
  ["AI", "Is zero data retention available?", "Yes. A firm whose Anthropic organization has a zero data retention agreement can use its own key and mark it in Settings. Settings shows which retention terms apply to the firm's AI use."],
  ["AI", "What data is sent to the AI provider?", "Only what each request needs: the question, earlier turns of the thread, and passages from the firm's own files."],
  ["AI", "Can the firm turn off outside sources?", "Yes. Admins can turn off web search, SEC filings, Drive and OneDrive import, Spaces and the Word add-in. The server enforces each switch."],
  ["Development", "How is code checked for security?", "Every change runs a dependency audit, secret scan, static code scan (CodeQL) and the test suite before it can merge."],
  ["Development", "Is a Content Security Policy used?", "Yes, on every page, with a per-request nonce. No other site can frame the app; only Office can frame the Word add-in."],
  ["Development", "Are there rate limits?", "Yes. Sign-in tries are limited per email and IP. AI and import routes are limited per person and per firm, on top of a monthly token cap."],
  ["Operations", "Is the service monitored?", "Yes. A health check covers the database, file storage and job queue, and server errors go to an error tracker without customer content."],
  ["Operations", "Has a penetration test been done?", "[confirm: date and firm of the latest test, and that all high and medium findings are fixed]"],
  ["Compliance", "Is the provider SOC 2 audited?", "[confirm: SOC 2 Type I in progress with the audit date]"],
  ["Compliance", "Is a DPA available?", "Yes. Download it from the trust page."],
  ["Incidents", "How fast are customers told about a breach?", "Without undue delay and within 72 hours of becoming aware of it."],
  ["Subprocessors", "Which subprocessors are used?", "Anthropic, OVH Cloud, Cloudflare (if R2 storage is used), Amazon Web Services, Stripe, Voyage AI (if search by meaning is used), Nango (if a connected app is used), an error tracking service (if used), and Google or Microsoft only when a firm turns them on. The list is on the trust page."],
];
