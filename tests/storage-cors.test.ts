// Browser uploads to cloud storage: the health check asks the bucket the way a browser does before
// an upload (a CORS preflight for PUT) and reports when the bucket's CORS rule is missing.
// A fake bucket answers through a fake fetch. Run: npx tsx --conditions=react-server --test tests/storage-cors.test.ts
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";

const OK = 200;
const FORBIDDEN = 403;
const APP = "https://app.example.com";

process.env.S3_BUCKET = "files";
process.env.S3_ENDPOINT = "https://bucket.test";
process.env.S3_REGION = "auto";
process.env.S3_ACCESS_KEY_ID = "key";
process.env.S3_SECRET_ACCESS_KEY = "secret";
process.env.APP_URL = `${APP}/`;

type Rule = { origin: string; methods: string } | null;
const realFetch = globalThis.fetch;
const asked: { method: string; origin: string; url: string }[] = [];

function bucketWith(rule: Rule): typeof fetch {
  return async (input, init) => {
    const headers = new Headers(init?.headers);
    asked.push({ method: init?.method ?? "GET", origin: headers.get("origin") ?? "", url: String(input) });
    if (!rule || (rule.origin !== "*" && rule.origin !== headers.get("origin"))) return new Response("CORSResponse: This CORS request is not allowed.", { status: FORBIDDEN });
    return new Response(null, { status: OK, headers: { "Access-Control-Allow-Origin": rule.origin, "Access-Control-Allow-Methods": rule.methods } });
  };
}

afterEach(() => {
  globalThis.fetch = realFetch;
  asked.length = 0;
});

test("a bucket that allows PUT from the app passes", async () => {
  globalThis.fetch = bucketWith({ origin: APP, methods: "PUT" });
  const { browserUploadsCheck } = await import("../lib/health");
  assert.equal(await browserUploadsCheck(), true);
  assert.equal(asked[0].method, "OPTIONS");
  assert.equal(asked[0].origin, APP, "the trailing slash of APP_URL is dropped");
  assert.ok(asked[0].url.startsWith("https://bucket.test/files/health/cors-check?"), "it asks about a presigned upload link");
});

test("a bucket open to every address passes", async () => {
  globalThis.fetch = bucketWith({ origin: "*", methods: "GET, PUT" });
  const { browserUploadsCheck } = await import("../lib/health");
  assert.equal(await browserUploadsCheck(), true);
});

test("no CORS rule, the wrong address or no PUT fails", async () => {
  const { browserUploadsCheck } = await import("../lib/health");
  globalThis.fetch = bucketWith(null);
  assert.equal(await browserUploadsCheck(), false);
  globalThis.fetch = bucketWith({ origin: "https://other.example.com", methods: "PUT" });
  assert.equal(await browserUploadsCheck(), false);
  globalThis.fetch = bucketWith({ origin: APP, methods: "GET" });
  assert.equal(await browserUploadsCheck(), false);
});

test("a bucket that cannot be reached fails instead of throwing", async () => {
  globalThis.fetch = async () => {
    throw new Error("connect refused");
  };
  const { browserUploadsCheck } = await import("../lib/health");
  assert.equal(await browserUploadsCheck(), false);
});
