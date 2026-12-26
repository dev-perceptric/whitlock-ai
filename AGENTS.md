<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Screens and forms

These are house rules. `tests/native-controls.test.ts` fails when a screen breaks one.

- **Forms open as a page, never as a pop-up.** Use `Wizard` from `components/Wizard.tsx`. Ask one question per step, and give anything with several parts a last step to check it. Use `Panel` for results and pickers.
- **Never use the browser's own dropdowns, date pickers, suggestion lists or dialogs.** Use `Select`, `DateField`, `Suggest`, `Choices` (a few options shown as cards) and `confirmBox` or `noticeBox`.

## Writing

Before you write or edit text that people read on the website, use the skills in `.claude/skills`. Start with `writing-voice`, which leads to the right one: `write-how-to`, `write-comparison`, `write-page` or `review-writing`. Articles come from `docs/articles-plan.md`, and new titles need a yes first. `npx tsx scripts/check-writing.ts` checks every article, and `tests/guides.test.ts` fails when one breaks a rule.
