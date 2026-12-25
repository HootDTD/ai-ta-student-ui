import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../mock/verify.mjs", import.meta.url));
// Nothing may reach a real port from here: fetch only reports the address and stops the script.
const noNetwork = `data:text/javascript,globalThis.fetch = async (url) => { console.log("FETCH " + url); process.exit(7); };`;
const run = (...args) => spawnSync(process.execPath, ["--import", noNetwork, script, ...args], { encoding: "utf8" });

test("the mock check resets nothing unless it is told which mock", () => {
  for (const args of [[], ["--mock"], ["--next", "http://127.0.0.1:1"], ["--mock", "--scenarios"]]) {
    const r = run(...args);
    assert.equal(r.status, 2, args.join(" "));
    assert.doesNotMatch(r.stdout, /FETCH/);
    assert.match(r.stderr, /--mock/);
  }
  assert.match(run("--mock", "http://127.0.0.1:1").stdout, /FETCH http:\/\/127\.0\.0\.1:1\/__mock\/reset/);
});
