import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { callTool, tools, vaultRoot } from "./mcp-stdio.mjs";

function toolValue(result) {
  return JSON.parse(result.content.find((item) => item.type === "text").text);
}

async function call(name, args) {
  return toolValue(await callTool(name, args));
}

async function withProject(t) {
  const projectRoot = await fs.mkdtemp(path.join(os.tmpdir(), "archify-tools-"));
  t.after(() => fs.rm(projectRoot, { recursive: true, force: true }));
  return projectRoot;
}

async function exampleSpec() {
  return JSON.parse(await fs.readFile(path.join(
    vaultRoot, "03-skills-catalog", "sources", "external", "archify", "examples", "web-app.architecture.json"
  ), "utf8"));
}

function windowsVisualBrowser() {
  if (process.platform !== "win32") return "";
  const override = String(process.env.ARCHIFY_CHROME || "").trim();
  if (override) return existsSync(override) ? override : "";
  const roots = [process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA].filter(Boolean);
  const candidates = roots.flatMap((root) => [
    path.join(root, "Google", "Chrome", "Application", "chrome.exe"),
    path.join(root, "Microsoft", "Edge", "Application", "msedge.exe")
  ]);
  return candidates.find((candidate) => existsSync(candidate)) || "";
}

const vendoredArchifyCli = path.join(
  vaultRoot,
  "03-skills-catalog",
  "sources",
  "external",
  "archify",
  "bin",
  "archify.mjs"
);

test("all Archify tools are defined", () => {
  const names = new Set(tools.map((tool) => tool.name));
  for (const name of [
    "archify_doctor", "archify_guide", "archify_validate", "archify_render", "archify_deliver",
    "archify_visual_check", "archify_compare", "archify_migrate", "archify_brands"
  ]) assert.equal(names.has(name), true, `Missing ${name}`);
});

test("archify_doctor reports a ready vendored CLI", async () => {
  const result = await call("archify_doctor", {});
  assert.equal(result.status, "success", result.stderr || result.stdout);
  assert.match(result.checks, /Archify is ready\./);
  assert.ok(result.cli_path.endsWith(path.join("archify", "bin", "archify.mjs")));
});

test("archify_validate returns validation evidence for a shipped example", async (t) => {
  const projectRoot = await withProject(t);
  const result = await call("archify_validate", {
    project_path: projectRoot,
    artifact_location: "project",
    diagram_type: "architecture",
    spec: await exampleSpec()
  });
  assert.equal(result.status, "success", result.error);
  assert.equal(result.validation.ok, true);
  assert.ok(Array.isArray(result.validation.checks));
  assert.ok(result.validation.checks.length > 0);
});

test("Archify refuses conflicting specification sources before writing any artifact", async (t) => {
  const projectRoot = await withProject(t);
  const spec = await exampleSpec();
  await fs.writeFile(path.join(projectRoot, "other.json"), "{}");
  for (const name of ["archify_validate", "archify_render", "archify_deliver"]) {
    await assert.rejects(call(name, {
      project_path: projectRoot,
      artifact_location: "project",
      diagram_type: "architecture",
      spec,
      spec_path: "other.json",
      output_path: "conflict.html"
    }), /exactly one of spec or spec_path/);
  }
  assert.deepEqual(await fs.readdir(projectRoot), ["other.json"]);
});

test("archify_validate returns failure status and structured diagnostics for an invalid specification", async (t) => {
  const projectRoot = await withProject(t);
  const result = await call("archify_validate", {
    project_path: projectRoot,
    artifact_location: "project",
    diagram_type: "architecture",
    spec: {}
  });
  assert.equal(result.status, "failed");
  assert.ok(result.exit);
  assert.ok(result.diagnostics.length > 0);
  for (const diagnostic of result.diagnostics) {
    assert.ok(diagnostic.subject);
    assert.ok(diagnostic.evidence);
    assert.ok(Array.isArray(diagnostic.supportedFixes));
  }
});

test("archify_deliver writes HTML and a SHA-256 receipt", async (t) => {
  const projectRoot = await withProject(t);
  const result = await call("archify_deliver", {
    project_path: projectRoot,
    artifact_location: "project",
    output_path: "docs/diagrams/web-app.html",
    diagram_type: "architecture",
    spec: await exampleSpec()
  });
  assert.equal(result.status, "success", result.error);
  assert.equal(result.receipt.ok, true);
  assert.match(result.receipt.specification.sha256, /^[a-f0-9]{64}$/);
  assert.match(result.receipt.artifact.sha256, /^[a-f0-9]{64}$/);
  await fs.access(path.join(projectRoot, "docs", "diagrams", "web-app.html"));
  await fs.access(result.report_path);
});

test("archify_visual_check completes a real Windows browser pass in a scratch project", {
  skip: !existsSync(vendoredArchifyCli) || process.platform !== "win32" || !windowsVisualBrowser()
    ? "vendored Archify or a supported Windows browser is unavailable"
    : false
}, async (t) => {
  const projectRoot = await withProject(t);
  const outputPath = "docs/diagrams/isolated-visual.html";
  const artifactPath = path.join(projectRoot, outputPath);
  const priorChrome = process.env.ARCHIFY_CHROME;
  // Keep the OS-owned Windows shell-folder variables intact; test/setup.mjs
  // isolates AI_DEV_* state, and Archify gives the browser a separate profile.
  process.env.ARCHIFY_CHROME = windowsVisualBrowser();
  try {
    const delivery = await call("archify_deliver", {
      project_path: projectRoot,
      artifact_location: "project",
      output_path: outputPath,
      diagram_type: "architecture",
      spec: await exampleSpec()
    });
    assert.equal(delivery.status, "success", delivery.error);
    assert.equal(delivery.receipt?.ok, true);

    const result = await call("archify_visual_check", { artifact_path: artifactPath, project_path: projectRoot });
    assert.equal(result.status, "success", result.error || JSON.stringify(result.visual_check?.diagnostics));
    assert.equal(result.visual_check?.status, "pass");
    assert.equal(result.visual_check?.containment?.status, "pass");
    assert.equal(result.visual_check?.readability?.status, "pass");
    assert.equal(result.visual_check?.captures?.screenshots?.length, 4);
    const sidecarDir = path.dirname(artifactPath);
    await fs.access(path.join(sidecarDir, result.visual_check.sidecars.contactSheet));
    for (const screenshot of result.visual_check.captures.screenshots) {
      await fs.access(path.join(sidecarDir, screenshot.file));
    }
  } finally {
    if (priorChrome === undefined) delete process.env.ARCHIFY_CHROME;
    else process.env.ARCHIFY_CHROME = priorChrome;
  }
});
