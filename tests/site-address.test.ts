import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { isSite, onApp, onSite, otherAddress } from "../lib/site";

const go = (host: string, path: string, search = "") => otherAddress(host, path, search);

beforeEach(() => {
  process.env.APP_URL = "https://app.example.com";
  process.env.SITE_URL = "https://example.com";
});

test("the main address serves the public pages itself", () => {
  for (const path of ["/", "/platform", "/platform/medical-specials", "/practice-areas", "/practice-areas/litigation", "/use-cases", "/use-cases/nda-review", "/industries", "/industries/energy", "/teams/in-house", "/pricing", "/contact", "/terms", "/privacy", "/trust", "/trust/dpa.docx", "/.well-known/security.txt"]) assert.equal(go("example.com", path), null, path);
});

test("the main address sends everything else to the app and keeps the rest of the link", () => {
  assert.equal(go("example.com", "/signup"), "https://app.example.com/signup");
  assert.equal(go("example.com", "/invite/abc", "?x=1"), "https://app.example.com/invite/abc?x=1");
  assert.equal(go("example.com", "/pricing-old"), "https://app.example.com/pricing-old");
});

test("www goes to the main address, on the same page", () => {
  assert.equal(go("www.example.com", "/pricing", "?from=mail"), "https://example.com/pricing?from=mail");
});

test("a path can't send people to another site", () => {
  assert.equal(new URL(go("example.com", "//evil.test/x")!).host, "app.example.com");
  assert.equal(new URL(go("www.example.com", "//evil.test/x")!).host, "example.com");
});

test("the app and the server's own health check are left alone", () => {
  for (const host of ["app.example.com", "127.0.0.1:3000", ""]) assert.equal(go(host, "/login"), null, host);
});

test("the homepage shows on the main address only", () => {
  assert.equal(isSite("example.com"), true);
  assert.equal(isSite("app.example.com"), false);
});

test("links name the right address", () => {
  assert.equal(onApp("/signup"), "https://app.example.com/signup");
  assert.equal(onSite("/"), "https://example.com/");
});

test("with no main address set, one address does both jobs", () => {
  delete process.env.SITE_URL;
  delete process.env.APP_URL;
  assert.equal(go("localhost:3000", "/login"), null);
  assert.equal(isSite("localhost:3000"), true);
  assert.equal(onApp("/signup"), "/signup");
  assert.equal(onSite("/"), "/");
});
