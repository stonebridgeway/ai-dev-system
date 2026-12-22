import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { VERSIONED_FILES, releaseVersionMismatches, statedVersions } from "./release-version-check.mjs";

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), "release-version-check.mjs");
const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: "utf8", windowsHide: true, shell: false, env: { ...process.env, GITHUB_REF_NAME: "" } });

test("a tag matches only the version every package and lockfile states", () => {
  const stated = [
    ...statedVersions("ai-dev-mcp-server/package.json", { version: "3.0.0" }),
    ...statedVersions("desktop/package-lock.json", { version: "3.0.0", packages: { "": { version: "2.9.0" } } })
  ];
  assert.deepEqual(releaseVersionMismatches("v3.0.0", stated).mismatches, [{ file: "desktop/package-lock.json", field: 'packages[""].version', version: "2.9.0" }]);
  assert.equal(releaseVersionMismatches("refs/tags/v3.0.0", stated.slice(0, 1)).mismatches.length, 0);
  assert.equal(releaseVersionMismatches("v3.0.1", stated.slice(0, 1)).mismatches.length, 1);
  assert.equal(releaseVersionMismatches("v3.1.0-rc.1", [{ file: "x", field: "version", version: "3.1.0-rc.1" }]).mismatches.length, 0);
  for (const bad of ["", "3.0.0", "v3.0", "release-3", "v3.0.0 ; echo"]) assert.match(releaseVersionMismatches(bad, stated).error, /is not a release tag/);
  assert.deepEqual(statedVersions("desktop/package.json", {}), [{ file: "desktop/package.json", field: "version", version: "" }]);
});

test("the check passes for this repository's own version and refuses another", async () => {
  const { default: server } = await import("../package.json", { with: { type: "json" } });
  const own = run(`v${server.version}`);
  assert.equal(own.status, 0, own.stderr);
  assert.match(own.stdout, new RegExp(`Tag v${server.version.replaceAll(".", "\\.")} matches`));
  const other = run("v0.0.1");
  assert.equal(other.status, 1);
  for (const file of VERSIONED_FILES) assert.match(other.stderr, new RegExp(file.replaceAll(".", "\\.")));
  assert.equal(run("not-a-tag").status, 2);
});
