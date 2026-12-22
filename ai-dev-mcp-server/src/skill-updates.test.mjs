import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

test("parallel overlay edits survive sync and a targeted card refresh retains other skills", async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "ai-dev-skill-updates-"));
  const env = {
    AI_DEV_HOME: path.join(root, "runtime"),
    AI_DEV_STATE_ROOT: path.join(root, "state"),
    AI_DEV_SEARCH_INDEX_DIR: path.join(root, "search"),
    AI_DEV_VAULT_ROOT: path.join(root, "vault")
  };
  const previous = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);
  t.after(async () => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    await fs.rm(root, { recursive: true, force: true, maxRetries: 5 });
  });
  const { callTool, vaultRoot, usageLedger } = await import("./mcp-stdio.mjs");
  assert.equal(vaultRoot, env.AI_DEV_VAULT_ROOT);
  const run = async (name, args = {}) => JSON.parse((await callTool(name, args)).content[0].text);
  const names = Array.from({ length: 6 }, (_, index) => `qa-skill-${index}`);
  const catalog = path.join(vaultRoot, "03-skills-catalog");
  const items = [];
  for (const name of names) {
    const relative = `sources/custom/${name}/SKILL.md`;
    const target = path.join(catalog, relative);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, `---\nname: ${name}\ndescription: Test ${name}\n---\n`);
    items.push({ name, path: relative, source: "custom", description: `Test ${name}` });
  }
  const registry = path.join(catalog, "registries", "skills.index.json");
  await fs.mkdir(path.dirname(registry), { recursive: true });
  const membrane = { name: "qa-membrane", source: "external/membrane", path: "sources/external/membrane/qa-membrane/SKILL.md", description: "Test Membrane card" };
  const membraneFile = path.join(catalog, membrane.path);
  await fs.mkdir(path.dirname(membraneFile), { recursive: true });
  await fs.writeFile(membraneFile, "---\nname: qa-membrane\ndescription: Test Membrane card\n---\n");
  await fs.writeFile(registry, JSON.stringify([...items, membrane]));
  const future = new Date(Date.now() + 60_000);
  await fs.utimes(registry, future, future);
  try {
    await run("sync_skill_overlays");
    const writes = names.map((name) => run("upsert_skill_overlay", {
      name, source: "custom", overlay: { description: `Edited ${name}` }, rebuild_registry: false
    }));
    writes.push(run("sync_skill_overlays"));
    await Promise.all(writes);
    const { skills } = await run("list_skill_overlays");
    assert.deepEqual(skills.map((item) => item.description).sort(), names.map((name) => `Edited ${name}`));
    assert.equal((await run("sync_skill_cards")).total, names.length);
    assert.equal((await run("sync_skill_cards", { name: names[0] })).total, 1);
    await run("sync_skill_cards", { name: "no-such-skill" });
    assert.deepEqual((await run("list_skill_cards")).map((item) => item.name), names);
    assert.equal((await run("sync_skill_cards", { include_membrane: true })).total, names.length + 1);
    assert.equal((await run("sync_skill_cards")).total, names.length);
    assert.deepEqual((await run("list_skill_cards", { source: membrane.source })).map((card) => card.name), [membrane.name]);
    // Removing a source leaves its metadata for later review. It must not
    // prevent an unrelated skill from being edited.
    await fs.writeFile(registry, JSON.stringify(items.slice(1)));
    await fs.utimes(registry, future, future);
    const updated = await run("upsert_skill_overlay", {
      name: names[1], source: "custom", overlay: { description: "New" }, rebuild_registry: false
    });
    assert.equal(updated.action, "skill_overlay_upserted");
    const sync = await run("sync_skill_overlays");
    assert.deepEqual(sync.summary.orphan_overlays, [`custom:${names[0]}`]);
    await assert.rejects(run("upsert_skill_overlay", {
      name: names[0], source: "custom", overlay: { description: "Missing" }, rebuild_registry: false
    }), /target not found/);

  } finally {
    await usageLedger.flush();
  }
});
