import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import test from "node:test";
import { fileURLToPath } from "node:url";

const inferenceTest = fileURLToPath(new URL("./dense-onnx-inference.test.mjs", import.meta.url));

test("the ONNX inference gate fails instead of skipping when weights are required", (t) => {
  const modelDir = mkdtempSync(path.join(os.tmpdir(), "ai-dev-inference-gate-"));
  t.after(() => rmSync(modelDir, { recursive: true, force: true }));

  const env = { ...process.env, BGE_M3_ONNX_DIR: modelDir };
  // Start a new test runner instead of inheriting this test worker's IPC mode.
  delete env.NODE_TEST_CONTEXT;

  for (const [required, expectedStatus, expectedSkipped] of [["0", 0, 1], ["1", 1, 0]]) {
    const result = spawnSync(process.execPath, ["--test", "--test-reporter=tap", inferenceTest], {
      encoding: "utf8",
      env: { ...env, AI_DEV_REQUIRE_ONNX_INFERENCE: required }
    });

    assert.ifError(result.error);
    assert.equal(result.status, expectedStatus, result.stdout + result.stderr);
    assert.match(result.stdout, new RegExp(`^# skipped ${expectedSkipped}$`, "m"));
    assert.match(result.stdout, /the pinned export is not in .*\(\d+ file\(s\) missing, 0 mismatched\)/);
  }
});
