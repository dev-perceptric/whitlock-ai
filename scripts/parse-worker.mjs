// Bundle lib/parse-worker.ts into one plain JavaScript file, so files can be read in their own
// thread in production. Runs before build. Pass a path to write it somewhere else.
import { build } from "esbuild";
import path from "node:path";

await build({
  entryPoints: ["lib/parse-worker.ts"],
  outfile: process.argv[2] ?? path.join("scripts", "parse-worker.out.mjs"),
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  conditions: ["react-server"],
  // Some packages inside are older and still call require().
  banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
  logLevel: "warning",
});
