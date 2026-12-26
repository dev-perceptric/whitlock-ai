import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { FAKE_KEY as KEY, FAKE_NEW_KEY } from "./helpers/stripe-keys";

// deploy/stripe-setup.sh against a fake Stripe, in a folder of its own.

const OK = 200;
const BAD_REQUEST = 400;
const FORBIDDEN = 403;
const HOOK = "https://app.example.com/api/billing/webhook";
const calls: { method: string; url: string; body: string; auth: string }[] = [];
let forbidden = "";
let hooks: { url: string }[] = [];

const server = http.createServer((req, res) => {
  let body = "";
  req.on("data", (d) => (body += d));
  req.on("end", () => {
    const url = req.url ?? "";
    calls.push({ method: req.method ?? "", url, body, auth: req.headers.authorization ?? "" });
    const answer = (status: number, data: unknown) => res.writeHead(status).end(JSON.stringify(data, null, 2));
    if (forbidden && url.startsWith(forbidden)) return answer(FORBIDDEN, { error: {} });
    if (body.includes("whitlock_check")) return answer(BAD_REQUEST, { error: { message: "Received unknown parameter" } });
    if (url === "/v1/webhook_endpoints") {
      hooks.push({ url: HOOK });
      return answer(OK, { url: HOOK, secret: "whsec_made1" });
    }
    return answer(OK, { data: url.startsWith("/v1/webhook_endpoints") ? hooks : [] });
  });
});
before(() => new Promise<void>((done) => void server.listen(0, "127.0.0.1", done)));
after(() => void server.close());

function folder(appEnv: string): string {
  const dir = mkdtempSync(path.join(tmpdir(), "stripe-setup-"));
  copyFileSync("deploy/stripe-setup.sh", path.join(dir, "stripe-setup.sh"));
  writeFileSync(path.join(dir, "settings.env"), "APP_HOST=app.example.com\nSITE_HOST=example.com\n");
  writeFileSync(path.join(dir, "deploy.sh"), "echo RESTARTED\n");
  writeFileSync(path.join(dir, "app.env"), appEnv);
  return dir;
}
function run(dir: string, key: string): Promise<{ code: number | null; out: string }> {
  calls.length = 0;
  const env = { ...process.env, STRIPE_API_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, NO_PROXY: "127.0.0.1", no_proxy: "127.0.0.1" };
  const child = spawn("bash", [path.join(dir, "stripe-setup.sh")], { env });
  let out = "";
  child.stdout.on("data", (d) => (out += d));
  child.stderr.on("data", (d) => (out += d));
  child.stdin.end(`${key}\n`);
  return new Promise((done) => child.on("close", (code) => done({ code, out })));
}
const saved = (dir: string) => readFileSync(path.join(dir, "app.env"), "utf8");

test("saves both secrets, keeps the other settings, and restarts", async () => {
  const dir = folder("ANTHROPIC_API_KEY=keep-me");
  const { code, out } = await run(dir, KEY);
  assert.equal(code, 0, out);
  assert.equal(saved(dir), `ANTHROPIC_API_KEY=keep-me\nSTRIPE_WEBHOOK_SECRET=whsec_made1\nSTRIPE_SECRET_KEY=${KEY}\n`);
  assert.match(out, /RESTARTED/);
  assert.ok(!out.includes(KEY) && !out.includes("whsec_"), "secrets are never printed");
  assert.ok(calls.every((c) => c.auth === `Bearer ${KEY}`));
  const made = new URLSearchParams(calls.at(-1)?.body);
  assert.equal(made.get("url"), HOOK);

  // The webhook asks for exactly the messages the app handles.
  const code2 = readFileSync("lib/billing.ts", "utf8");
  const handlers = code2.slice(code2.indexOf("const HANDLERS"), code2.indexOf("/** Handle one webhook."));
  // Matches a quoted Stripe event name used as a key, as in `"invoice.paid": async`. Rejects "billing.refunded").
  // https://regex101.com/?regex=%22(%5Ba-z_.%5D%2B)%22%3A&flags=g&testString=%22invoice.paid%22%3A
  const handled = [...handlers.matchAll(/"([a-z_.]+)":/g)].map((m) => m[1]);
  assert.deepEqual(made.getAll("enabled_events[]").sort(), handled.sort());

  const again = await run(dir, FAKE_NEW_KEY);
  assert.equal(again.code, 0, again.out);
  assert.equal(saved(dir), `ANTHROPIC_API_KEY=keep-me\nSTRIPE_WEBHOOK_SECRET=whsec_made1\nSTRIPE_SECRET_KEY=${FAKE_NEW_KEY}\n`);
  assert.equal(hooks.length, 1, "replacing the key does not make a second webhook");
});

test("a wrong key, a missing permission or an unknown webhook changes nothing", async () => {
  const dir = folder("A=1\n");
  assert.match((await run(dir, "sk_test_abc")).out, /test key/);
  assert.match((await run(dir, "pk_live_abc")).out, /not a Stripe secret key/);
  assert.equal(calls.length, 0);
  forbidden = "/v1/charges";
  assert.match((await run(dir, KEY)).out, /Charges: Read/);
  forbidden = "";
  const { code, out } = await run(dir, KEY);
  assert.equal(code, 1);
  assert.match(out, /already has a webhook/);
  assert.equal(saved(dir), "A=1\n");
});
