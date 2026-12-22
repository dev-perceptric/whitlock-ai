// Files are read away from the web server, with limits, and outside services cannot hang a request.
// Run: npm test
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { textToDocx } from "../lib/docx";
import { parseMail } from "../lib/mail";
import { outbound } from "../lib/outbound";
import { extractPages, detectType } from "../lib/parse";
import { runAway } from "../lib/parse-away";

const dir = mkdtempSync(path.join(tmpdir(), "read-"));
const script = (name: string, body: string) => {
  const file = path.join(dir, name);
  writeFileSync(file, `import { parentPort, workerData } from "node:worker_threads";\n${body}`);
  return file;
};
const job = { kind: "pages" as const, mime: "text/plain" as const, data: Buffer.from("hello") };
const real = path.join(dir, "real.mjs");

before(() => void execFileSync(process.execPath, ["scripts/parse-worker.mjs", real]));
after(() => rmSync(dir, { recursive: true, force: true }));

test("a file that takes too long is stopped with a clear reason", async () => {
  const stuck = script("stuck.mjs", "while (true) {}");
  await assert.rejects(runAway(job, { script: stuck, ms: 300 }), /too long to read/);
});

test("a file that needs too much memory is stopped, and the server lives on", async () => {
  const greedy = script("greedy.mjs", "const a = []; while (true) a.push(new Array(1e5).fill(Math.random()));");
  await assert.rejects(runAway(job, { script: greedy, heapMb: 32 }), /too large to read/);
});

test("the built reader gives the same words as reading here", async () => {
  const file = await textToDocx(["The term is two years."], "NDA");
  const mime = detectType("a.docx")!;
  const away = await runAway({ kind: "pages", mime, data: file }, { script: real });
  assert.deepEqual(away, await extractPages(file, mime));
  assert.match(String(away), /two years/);
  assert.equal(file.length > 0, true, "the caller keeps its copy of the file");
});

test("a saved email comes back with its attachments", async () => {
  const eml = ["From: a@example.com", "Subject: Hi", "MIME-Version: 1.0", 'Content-Type: multipart/mixed; boundary="b"', "", "--b", "Content-Type: text/plain", "", "Body here", "--b", "Content-Type: text/plain", 'Content-Disposition: attachment; filename="a.txt"', "", "inside", "--b--", ""].join("\r\n");
  const mail = await runAway({ kind: "mail", filename: "x.eml", data: Buffer.from(eml) }, { script: real });
  assert.equal(mail.subject, "Hi");
  assert.ok(Buffer.isBuffer(mail.attachments[0].data));
  assert.match(mail.attachments[0].data.toString(), /inside/);
});

test("an Outlook email reads the same in its own thread", async () => {
  const data = readFileSync("tests/fixtures/outlook-with-attachment.msg");
  assert.deepEqual(await runAway({ kind: "mail", filename: "x.msg", data }, { script: real }), await parseMail("x.msg", data));
});

test("a damaged file fails with the reader's own error", async () => {
  await assert.rejects(runAway({ kind: "pages", mime: "application/pdf", data: Buffer.from("nope") }, { script: real }));
});

test("a service that never answers is given up on", async () => {
  const server = createServer(() => undefined);
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const { port } = server.address() as { port: number };
  try {
    await assert.rejects(outbound(`http://127.0.0.1:${port}/slow?secret=1`, {}, 200), (err: Error) => /127\.0\.0\.1 did not answer in time/.test(err.message) && !err.message.includes("secret"));
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
