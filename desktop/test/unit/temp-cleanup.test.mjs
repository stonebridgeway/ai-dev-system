import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { promisify } from "node:util";

// Resolve through the actual builder chain so a stale nested dependency fails the test.
const require = createRequire(import.meta.url);
const builder = createRequire(require.resolve("app-builder-lib"));
const squirrel = createRequire(builder.resolve("electron-builder-squirrel-windows"));
const installer = createRequire(squirrel.resolve("electron-winstaller"));
const temp = installer("temp");
const fromTemp = createRequire(installer.resolve("temp"));
const remove = fromTemp("rimraf");

test("the installer cleans up literal temp names through both APIs", async (t) => {
  assert.equal(remove, require("../../scripts/temp-cleanup/index.cjs"));
  temp.track();
  const first = temp.mkdirSync("AI Dev {one,two} [1]-");
  const sibling = first.replace("{one,two} [1]", "one 1");
  fs.mkdirSync(sibling);
  t.after(() => fs.rmSync(sibling, { recursive: true, force: true }));
  fs.writeFileSync(path.join(first, "payload"), "test");
  temp.cleanupSync();
  assert.equal(fs.existsSync(first), false);
  assert.equal(fs.existsSync(sibling), true);

  const second = await promisify(temp.mkdir)("si-");
  fs.writeFileSync(path.join(second, "payload"), "test");
  await promisify(temp.cleanup)();
  assert.equal(fs.existsSync(second), false);
  await promisify(remove)(second, { maxBusyTries: 6 });
  assert.equal(fs.existsSync(sibling), true);
});

test("cleanup refuses paths outside the temporary directory and never follows a directory link", async (t) => {
  const target = fs.mkdtempSync(path.join(os.tmpdir(), "cleanup-target-"));
  const child = path.join(target, "child");
  fs.mkdirSync(child);
  t.after(() => fs.rmSync(target, { recursive: true, force: true }));
  const link = target + "-link";
  fs.symlinkSync(target, link, process.platform === "win32" ? "junction" : "dir");
  remove.sync(link, { maxBusyTries: 6 });
  assert.equal(fs.existsSync(link), false);
  assert.throws(() => remove.sync(child, {}), /directly inside/);
  await assert.rejects(promisify(remove)("relative-name", {}), /directly inside/);
  assert.equal(fs.existsSync(child), true);
});
