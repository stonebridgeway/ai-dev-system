import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { verifyLocalDesktopAdapter } from "./security-local-adapter.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const source = path.join(repoRoot, "desktop", "scripts", "temp-cleanup");
const adapterPath = "scripts/temp-cleanup";

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "local-rimraf-integrity-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const adapter = path.join(root, ...adapterPath.split("/"));
  await fs.mkdir(adapter, { recursive: true });
  for (const file of await fs.readdir(source)) await fs.copyFile(path.join(source, file), path.join(adapter, file));
  const manifest = { devDependencies: { rimraf: `file:${adapterPath}` } };
  const lock = { packages: {
    "": { devDependencies: { rimraf: `file:${adapterPath}` } },
    "node_modules/rimraf": { resolved: adapterPath, link: true },
    [adapterPath]: { name: "ai-dev-temp-cleanup", version: "1.0.0", dev: true }
  } };
  return { root, adapter, manifest, lock };
}

test("desktop local rimraf matches the fixed link, package metadata and file digests", async (t) => {
  const { root, manifest, lock } = await fixture(t);
  assert.deepEqual(await verifyLocalDesktopAdapter(root, manifest, lock), []);
});

test("desktop local rimraf rejects an altered file and an unapproved extra file", async (t) => {
  const { root, adapter, manifest, lock } = await fixture(t);
  await fs.appendFile(path.join(adapter, "index.cjs"), "\n// changed\n");
  await fs.writeFile(path.join(adapter, "payload.cjs"), "module.exports = true;\n");
  const findings = await verifyLocalDesktopAdapter(root, manifest, lock);
  assert.ok(findings.some((finding) => finding.includes("index.cjs SHA-512")));
  assert.ok(findings.some((finding) => finding.includes("payload.cjs is not an approved")));
});

test("desktop local rimraf rejects missing files, wrong lock metadata and alternate paths", async (t) => {
  const { root, adapter, manifest, lock } = await fixture(t);
  await fs.unlink(path.join(adapter, "README.md"));
  manifest.devDependencies.rimraf = "file:other";
  lock.packages[""].devDependencies.rimraf = "file:other";
  lock.packages["node_modules/rimraf"].resolved = "../other";
  lock.packages[adapterPath].version = "1.0.1";
  const findings = await verifyLocalDesktopAdapter(root, manifest, lock);
  assert.ok(findings.some((finding) => finding.includes("must pin rimraf")));
  assert.ok(findings.some((finding) => finding.includes("versionless link")));
  assert.ok(findings.some((finding) => finding.includes("must identify")));
  assert.ok(findings.some((finding) => finding.includes("README.md is missing")));
});

test("desktop local rimraf cannot be declared as a runtime dependency", async (t) => {
  const { root, manifest, lock } = await fixture(t);
  manifest.dependencies = { rimraf: `file:${adapterPath}` };
  assert.ok((await verifyLocalDesktopAdapter(root, manifest, lock)).some((finding) => finding.includes("must not be a runtime dependency")));
});

test("desktop local rimraf rejects symbolic links", async (t) => {
  const { root, adapter, manifest, lock } = await fixture(t);
  try {
    await fs.symlink(path.join(adapter, "index.cjs"), path.join(adapter, "linked.cjs"));
  } catch (error) {
    if (process.platform === "win32" && ["EPERM", "EACCES", "UNKNOWN"].includes(error.code)) return t.skip("symbolic links are unavailable");
    throw error;
  }
  assert.ok((await verifyLocalDesktopAdapter(root, manifest, lock)).some((finding) => finding.includes("symbolic links are not allowed")));
});
