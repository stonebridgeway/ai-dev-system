import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

test("concurrent MCP note writers agree on who created a new note", async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "ai-dev-concurrent-notes-"));
  const home = process.env.AI_DEV_VAULT_ROOT;
  process.env.AI_DEV_VAULT_ROOT = root;
  t.after(async () => {
    if (home === undefined) delete process.env.AI_DEV_VAULT_ROOT;
    else process.env.AI_DEV_VAULT_ROOT = home;
    await fs.rm(root, { recursive: true, force: true, maxRetries: 5 });
  });
  const { callTool, vaultRoot } = await import("./mcp-stdio.mjs");
  assert.equal(vaultRoot, root);
  const entries = Array.from({ length: 6 }, (_, index) => "entry-" + index);
  const run = async (tool, note) => Promise.all(entries.map(async (content) => {
    try {
      const result = await callTool(tool, { path: note, content });
      if (result.isError) throw new Error(result.content[0].text);
      return JSON.parse(result.content[0].text).action;
    } catch (error) {
      assert.match(error.message, /Note already exists/);
      return "rejected";
    }
  }));

  const created = await run("write_knowledge_note", "02-knowledge/create.md");
  assert.equal(created.filter((action) => action === "created").length, 1);
  assert.equal(created.filter((action) => action === "rejected").length, entries.length - 1);
  const saved = await fs.readFile(path.join(root, "02-knowledge/create.md"), "utf8");
  assert.equal(saved, entries[created.indexOf("created")] + "\n");

  const appended = await run("append_knowledge_note", "02-knowledge/append.md");
  assert.equal(appended.filter((action) => action === "created").length, 1);
  assert.equal(appended.filter((action) => action === "appended").length, entries.length - 1);
  const lines = (await fs.readFile(path.join(root, "02-knowledge/append.md"), "utf8")).split("\n").filter(Boolean);
  assert.equal(lines.shift(), "# append");
  assert.deepEqual(lines.sort(), entries);

  const project = await fs.mkdtemp(path.join(os.tmpdir(), "ai-dev-card-writes-"));
  t.after(() => fs.rm(project, { recursive: true, force: true, maxRetries: 5 }));
  const registration = await callTool("register_project", {
    project_path: project, project_name: "Concurrency", update_index: false
  });
  const card = JSON.parse(registration.content[0].text);
  assert.equal(card.action, "created");
  await Promise.all(entries.map(async (content) => {
    const response = await callTool("update_project_card", {
      name: "Concurrency", content, update_index: false
    });
    assert.equal(JSON.parse(response.content[0].text).action, "section_appended");
  }));
  const text = await fs.readFile(path.join(root, card.card_path), "utf8");
  assert.deepEqual(text.match(/entry-\d/g)?.sort(), entries);
});
