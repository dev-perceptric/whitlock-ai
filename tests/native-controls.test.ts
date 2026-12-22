import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

// House rule: Whitlock draws its own controls. The browser's dropdowns, date pickers, suggestion
// lists and dialogs look different on every computer, and forms open as a page, never as a pop-up.

const ROOT = path.join(import.meta.dirname, "..");
const files = ["components", "app"].flatMap((dir) =>
  readdirSync(path.join(ROOT, dir), { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(".tsx"))
    .map((f) => path.join(dir, f)),
);
/** The search box (Cmd+K) and the yes/no box are the two things that may sit over a page. */
const MAY_FLOAT = ["components/CommandPalette.tsx", "components/Confirm.tsx"];

const BANNED: { what: string; use: string; find: string[]; except?: string[] }[] = [
  { what: "a system dropdown", use: "components/Select.tsx", find: ["<select", "<option"] },
  { what: "a system suggestion list", use: "components/Suggest.tsx", find: ["<datalist"] },
  { what: "a system date picker", use: "components/DateField.tsx", find: ['type="date"', 'type="time"', 'type="datetime-local"', 'type="month"'] },
  { what: "a browser dialog", use: "components/Confirm.tsx", find: ["window.confirm(", "window.alert(", "window.prompt(", " confirm(", "!confirm(", " alert(", " prompt("] },
  { what: "a pop-up form", use: "components/Wizard.tsx", find: ['className="overlay"', 'className="modal', "./Modal"], except: MAY_FLOAT },
];

for (const { what, use, find, except = [] } of BANNED) {
  test(`no screen uses ${what} (use ${use})`, () => {
    const hits = files
      .filter((f) => !except.includes(f))
      .flatMap((f) =>
        readFileSync(path.join(ROOT, f), "utf8")
          .split("\n")
          .flatMap((line, i) => (find.some((text) => line.includes(text)) ? [`${f}:${i + 1}`] : [])),
      );
    assert.deepEqual(hits, []);
  });
}
