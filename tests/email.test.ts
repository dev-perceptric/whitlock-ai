import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { POST } from "../app/api/email/events/route";
import { emailConfigured, sendEmail } from "../lib/email";

// Emails through a fake Claritia, its news about lost emails, and deploy/emails.sh against a fake docker.

const ACCEPTED = 202;
const OK = 200;
const BAD_REQUEST = 400;
const REFUSED = 422;
const BUSY = 503;
const SECOND_MS = 1000;
const mail = { to: "ada@example.com", subject: "Hello", text: "Hi", html: "<p>Hi</p>" };
const calls: { url: string; auth: string; body: Record<string, string> }[] = [];
let answers: [number, object][] = [];

const server = http.createServer((req, res) => {
  let body = "";
  req.on("data", (d) => (body += d));
  req.on("end", () => {
    calls.push({ url: req.url ?? "", auth: req.headers.authorization ?? "", body: JSON.parse(body) });
    const [status, data] = answers.shift() ?? [ACCEPTED, { id: "tx_1", status: "queued" }];
    res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(data));
  });
});
before(async () => {
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  Object.assign(process.env, { CLARITIA_API_URL: `${base}/claritia`, RESEND_API_URL: `${base}/resend`, RESEND_API_KEY: "re_1", CLARITIA_API_KEY: "ck_1", CLARITIA_WEBHOOK_SECRET: "whsec_c" });
});
after(() => void server.close());
beforeEach(() => {
  calls.length = 0;
  answers = [];
});

async function quietly<T>(run: () => Promise<T>): Promise<{ value: T; lines: string[] }> {
  const lines: string[] = [];
  const real = console.error;
  console.error = (...a: unknown[]) => void lines.push(a.join(" "));
  try {
    return { value: await run(), lines };
  } finally {
    console.error = real;
  }
}

test("with a Claritia key every email goes there, under Whitlock's name", async () => {
  assert.equal(await sendEmail(mail), true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "/claritia");
  assert.equal(calls[0].auth, "Bearer ck_1");
  assert.deepEqual({ ...calls[0].body, idempotency_key: "" }, { ...mail, email: "product", from_name: "Whitlock", idempotency_key: "" });
});

test("a hiccup is tried once more with the same key, and a refusal is not", async () => {
  answers = [[BUSY, {}]];
  assert.equal(await sendEmail(mail), true);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].body.idempotency_key, calls[1].body.idempotency_key);
  calls.length = 0;
  answers = [[REFUSED, { error: { message: "Check the to address." } }]];
  const { value, lines } = await quietly(() => sendEmail(mail));
  assert.equal(value, false);
  assert.equal(calls.length, 1);
  assert.match(lines[0], /Check the to address/);
});

test("a blocked address counts as not sent, so the invite link shows on screen", async () => {
  answers = [[ACCEPTED, { id: "tx_1", status: "suppressed" }]];
  assert.equal((await quietly(() => sendEmail(mail))).value, false);
});

test("Resend is used only without a Claritia key", async () => {
  delete process.env.CLARITIA_API_KEY;
  try {
    assert.equal(emailConfigured(), true);
    assert.equal(await sendEmail(mail), true);
    assert.equal(calls[0].url, "/resend");
  } finally {
    process.env.CLARITIA_API_KEY = "ck_1";
  }
});

test("news about a lost email needs Claritia's signature, and only the id is logged", async () => {
  const body = JSON.stringify({ type: "email.bounced", data: { id: "tx_9", to: "ada@example.com" } });
  const t = Math.floor(Date.now() / SECOND_MS);
  const post = (secret: string) =>
    POST(new Request("https://app.test/api/email/events", { method: "POST", body, headers: { "claritia-signature": `t=${t},v1=${crypto.createHmac("sha256", secret).update(`${t}.${body}`).digest("hex")}` } }));
  const { lines } = await quietly(async () => {
    assert.equal((await post("whsec_c")).status, OK);
    assert.equal((await post("another")).status, BAD_REQUEST);
    delete process.env.CLARITIA_WEBHOOK_SECRET;
    assert.equal((await post("")).status, BAD_REQUEST);
    process.env.CLARITIA_WEBHOOK_SECRET = "whsec_c";
  });
  assert.equal(lines.length, 1);
  assert.ok(lines[0].includes("tx_9") && !lines[0].includes("ada@"));
});

test("emails.sh waits for the records, saves both secrets only once a test email went, and restarts", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "emails-"));
  const file = (name: string, text: string) => writeFileSync(path.join(dir, name), text, { mode: 0o755 });
  copyFileSync("deploy/emails.sh", path.join(dir, "emails.sh"));
  file("settings.env", "APP_HOST=app.example.com\n");
  file("deploy.sh", "echo RESTARTED\n");
  file("app.env", "ANTHROPIC_API_KEY=keep-me");
  file("answers", "me@example.com\n\n");
  file(
    "docker",
    `#!/usr/bin/env bash
cd ${dir}
case "$*" in
"ps -q") echo x1;;
inspect*) echo "x1 ghcr.io/perceptric/claritia-intel:latest";;
*" connect "*) echo "$*" >> asked; state=missing; ready=no; [ "$(wc -l < asked)" -lt 2 ] || { state=verified; ready=yes; }
  printf 'ready\\t%s\\ndomain\\taskwhitlock.com\\nzone\\taskwhitlock.com\\nrecord\\t%s\\tMX\\tbounce\\tfeedback.example.com\\t10\\t\\n' $ready $state;;
*" keys "*) echo "$*" >> asked; printf 'key\\tck_live_1\\nsecret\\twhsec_1\\n';;
esac
`,
  );
  file("curl", `#!/usr/bin/env bash\ncat > ${dir}/header\nprintf '{"id":"tx_1","status":"queued"}\\n%s' "$SENT"\n`);
  const run = (sent: string) => {
    const r = spawnSync("bash", [path.join(dir, "emails.sh")], { env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, EMAILS_ANSWERS: path.join(dir, "answers"), EVERY: "0", SENT: sent }, encoding: "utf8" });
    return { code: r.status, out: r.stdout + r.stderr };
  };
  const saved = () => readFileSync(path.join(dir, "app.env"), "utf8");
  const failed = run("401");
  assert.equal(failed.code, 1, failed.out);
  assert.match(failed.out, /feedback\.example\.com[\s\S]*not found yet/);
  assert.equal(saved(), "ANTHROPIC_API_KEY=keep-me");
  const ok = run("202");
  assert.equal(ok.code, 0, ok.out);
  assert.match(ok.out, /RESTARTED[\s\S]*Emails are on/);
  assert.equal(saved(), "ANTHROPIC_API_KEY=keep-me\nCLARITIA_WEBHOOK_SECRET=whsec_1\nCLARITIA_API_KEY=ck_live_1\n");
  assert.ok(![failed, ok].some((r) => /ck_live|whsec_/.test(r.out)), "secrets are never printed");
  assert.equal(readFileSync(path.join(dir, "header"), "utf8"), "Authorization: Bearer ck_live_1\n");
  assert.match(readFileSync(path.join(dir, "asked"), "utf8"), /connect Whitlock me@example\.com no-reply@askwhitlock\.com[\s\S]*keys Whitlock me@example\.com https:\/\/app\.example\.com\/api\/email\/events/);
});
