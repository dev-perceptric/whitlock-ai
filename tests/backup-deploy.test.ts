import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// A running container keeps the script it started with. Without this, the backup that should skip the case library
// went on copying all of it every night.
test("a deploy restarts the backup service when its script changes", () => {
  const compose = readFileSync("deploy/docker-compose.yaml", "utf8");
  const backup = compose.slice(compose.indexOf("\n  backup:\n"), compose.indexOf("\nnetworks:\n"));
  assert.match(backup, /BACKUP_SCRIPT_SUM: "\$\{BACKUP_SCRIPT_SUM:-\}"/);
  const deploy = readFileSync("deploy/deploy.sh", "utf8");
  const saved = deploy.indexOf("BACKUP_SCRIPT_SUM=%s");
  assert.ok(saved > deploy.indexOf("} > .env") && saved < deploy.indexOf("up -d"), "saved after .env is written and before the start");
});
