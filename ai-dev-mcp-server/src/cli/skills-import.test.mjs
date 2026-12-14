import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { vaultIndexPath } from "../core/search-index-owner.mjs";

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const cli = path.join(serverRoot, "ai-dev-mcp-server", "bin", "ai-dev.mjs");
const repositoryUrl = "https://github.com/ai-dev-test/dry-run-no-op.git";

function toolValue(result) {
  return JSON.parse(result.content.find((item) => item.type === "text").text);
}

function runCli(args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cli, "skills", "import", repositoryUrl, ...args], {
      cwd: serverRoot,
      env,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (chunk) => { stdout += chunk; });
    child.stderr.setEncoding("utf8").on("data", (chunk) => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, stdout, stderr }));
  });
}

test("import_skill_repo non-selective dry runs plan clone/update without writing or rebuilding", async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "ai-dev-skill-import-dry-run-"));
  t.after(() => fs.rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

  const env = {
    AI_DEV_HOME: path.join(root, "runtime"),
    AI_DEV_STATE_ROOT: path.join(root, "state"),
    AI_DEV_SEARCH_INDEX_DIR: path.join(root, "search-index"),
    AI_DEV_VAULT_ROOT: path.join(root, "vault"),
    AI_DEV_DAEMON: "0"
  };
  const previous = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);
  try {
    const { callTool, searchIndexPath, vaultRoot } = await import("../mcp-stdio.mjs");
    const source = path.join(vaultRoot, "03-skills-catalog", "sources", "external");
    const target = path.join(source, "dry-run-no-op");
    const sourceBefore = await fs.readdir(source).catch(() => null);
    const indexBefore = await fs.stat(searchIndexPath).catch(() => null);

    const cloned = toolValue(await callTool("import_skill_repo", {
      repository_url: repositoryUrl,
      dry_run: true
    }));
    assert.equal(cloned.action, "planned");
    assert.equal(cloned.operation, "clone");
    assert.equal(await fs.stat(target).then(() => true, () => false), false, "clone plan must not create its target");
    assert.deepEqual(await fs.readdir(source).catch(() => null), sourceBefore, "clone plan must not create source folders");
    const indexAfterClone = await fs.stat(searchIndexPath).catch(() => null);
    assert.equal(indexAfterClone?.size ?? null, indexBefore?.size ?? null, "clone plan must not rebuild the search index");
    assert.equal(indexAfterClone?.mtimeMs ?? null, indexBefore?.mtimeMs ?? null, "clone plan must not rebuild the search index");

    await fs.mkdir(target, { recursive: true });
    await fs.writeFile(path.join(target, "sentinel.txt"), "leave existing repository untouched", "utf8");
    const updated = toolValue(await callTool("import_skill_repo", {
      repository_url: repositoryUrl,
      update_if_exists: true,
      dry_run: true
    }));
    assert.equal(updated.action, "planned");
    assert.equal(updated.operation, "update");
    assert.equal(await fs.readFile(path.join(target, "sentinel.txt"), "utf8"), "leave existing repository untouched");
    const indexAfterUpdate = await fs.stat(searchIndexPath).catch(() => null);
    assert.equal(indexAfterUpdate?.size ?? null, indexBefore?.size ?? null, "update plan must not rebuild the search index");
    assert.equal(indexAfterUpdate?.mtimeMs ?? null, indexBefore?.mtimeMs ?? null, "update plan must not rebuild the search index");

    const cliVault = path.join(root, "cli-vault");
    const cliRuntime = path.join(root, "cli-runtime");
    const cliEnv = {
      ...process.env,
      AI_DEV_HOME: cliRuntime,
      AI_DEV_STATE_ROOT: path.join(root, "cli-state"),
      AI_DEV_SEARCH_INDEX_DIR: path.join(root, "cli-index"),
      AI_DEV_VAULT_ROOT: cliVault,
      AI_DEV_DAEMON: "0"
    };
    const cliTarget = path.join(cliVault, "03-skills-catalog", "sources", "external", "dry-run-no-op");
    const cliIndex = path.join(root, "cli-index");
    const cliIndexPath = vaultIndexPath({ dir: cliIndex, vaultRoot: cliVault }).path;
    const cliIndexBefore = await fs.stat(cliIndexPath).catch(() => null);
    const cliClone = await runCli(["--dry-run"], cliEnv);
    assert.equal(cliClone.code, 0, cliClone.stderr);
    assert.match(cliClone.stdout, /^planned:/);
    assert.equal(await fs.stat(cliTarget).then(() => true, () => false), false, "CLI clone plan must not create its target");
    const cliIndexAfterClone = await fs.stat(cliIndexPath).catch(() => null);
    assert.equal(cliIndexAfterClone?.size ?? null, cliIndexBefore?.size ?? null, "CLI clone plan must not rebuild the index");
    assert.equal(cliIndexAfterClone?.mtimeMs ?? null, cliIndexBefore?.mtimeMs ?? null, "CLI clone plan must not rebuild the index");

    await fs.mkdir(cliTarget, { recursive: true });
    await fs.writeFile(path.join(cliTarget, "sentinel.txt"), "leave existing repository untouched", "utf8");
    const cliUpdate = await runCli(["--dry-run", "--update", "--json"], cliEnv);
    assert.equal(cliUpdate.code, 0, cliUpdate.stderr);
    assert.equal(JSON.parse(cliUpdate.stdout).operation, "update");
    assert.equal(await fs.readFile(path.join(cliTarget, "sentinel.txt"), "utf8"), "leave existing repository untouched");
    const cliIndexAfterUpdate = await fs.stat(cliIndexPath).catch(() => null);
    assert.equal(cliIndexAfterUpdate?.size ?? null, cliIndexBefore?.size ?? null, "CLI update plan must not rebuild the index");
    assert.equal(cliIndexAfterUpdate?.mtimeMs ?? null, cliIndexBefore?.mtimeMs ?? null, "CLI update plan must not rebuild the index");
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
