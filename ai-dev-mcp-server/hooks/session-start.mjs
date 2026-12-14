#!/usr/bin/env node
// SessionStart: inject the last handoff, open tasks, high-confidence instincts,
// and the installed rules index into the first turn (bounded, historical-only).
import fs from "node:fs";
import path from "node:path";
import { emitContext, git, hooksDisabled, identityRootOf, loadPolicy, memoryKeysOf, normalizeInput, openTasksFor, projectRootOf, readJson, readStdin, sessionsDirectory, stateRoot } from "./lib.mjs";

const MAX_CHARS = Number(process.env.AI_DEV_SESSION_START_MAX_CHARS || 8000);

// Every handoff the keys hold, newest first by saved_at. Not by file name:
// `hook-<id>.json` sorts after every `<timestamp>-….json`, so a name order put
// a months-old hook draft ahead of the handoff an agent saved today.
function handoffs(keys) {
  const records = [];
  const seen = new Set();
  for (const key of keys) {
    const directory = sessionsDirectory(key);
    let names = [];
    try {
      names = fs.readdirSync(directory).filter((name) => name.endsWith(".json") && !name.startsWith("observe-"));
    } catch {
      continue;
    }
    for (const name of names) {
      const record = readJson(path.join(directory, name));
      if (!record || seen.has(record.id)) continue;
      seen.add(record.id);
      if (record.next_step || (record.building && record.building.length > 40)) records.push(record);
    }
  }
  return records.sort((left, right) => String(right.saved_at).localeCompare(String(left.saved_at)));
}

// The second copy of chooseResumeSession (src/core/resume-selection.mjs): this
// hook runs in other repositories without the server package, and the two must
// pick the same handoff. The branch decides, not recency — the newest handoff
// of a repository may be another task's.
function chooseHandoff(records, branch) {
  const current = String(branch || "");
  if (!records.length) return { record: null, match: "none", candidates: [] };
  if (!current) return { record: records[0], match: "latest", candidates: [] };
  const same = records.find((record) => String(record.branch || "") === current);
  if (same) return { record: same, match: "branch", candidates: [] };
  const newestPerBranch = [];
  const seen = new Set();
  for (const record of records) {
    const key = String(record.branch || "");
    if (seen.has(key)) continue;
    seen.add(key);
    newestPerBranch.push(record);
  }
  if (newestPerBranch.length === 1) return { record: newestPerBranch[0], match: "other_branch", candidates: [] };
  return { record: null, match: "ambiguous", candidates: newestPerBranch.slice(0, 5) };
}

function instincts(keys) {
  const store = readJson(path.join(stateRoot(), "instincts.json"), { instincts: [] }) || { instincts: [] };
  return (store.instincts || [])
    .filter((item) => item.status === "active" && item.confidence >= 0.7
      && (item.scope === "global" || keys.includes(item.repository_id) || keys.includes(item.project_id)))
    .sort((left, right) => (right.confidence + (right.scope === "project" ? 0.25 : 0)) - (left.confidence + (left.scope === "project" ? 0.25 : 0)))
    .slice(0, 6);
}

function rulesIndex(projectRoot) {
  const directory = path.join(projectRoot, ".ai-dev", "rules");
  const files = [];
  try {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith(".md")) files.push(`.ai-dev/rules/${entry.name}`);
      if (entry.isDirectory()) for (const nested of fs.readdirSync(path.join(directory, entry.name))) if (nested.endsWith(".md")) files.push(`.ai-dev/rules/${entry.name}/${nested}`);
    }
  } catch {
    return [];
  }
  return files;
}

async function main() {
  const { raw } = await readStdin();
  if (hooksDisabled("session:start")) process.exit(0);
  const input = normalizeInput(raw);
  if (input.source && !["startup", "resume", "clear", "compact"].includes(input.source)) process.exit(0);
  const projectRoot = projectRootOf(input.cwd);
  // The memory is the project's the server names for this directory — in a
  // monorepo, the package's; policy, rules and git are the workspace's.
  const identityRoot = identityRootOf(input.cwd);
  // Repository key first, then the project key older records used: memory
  // written in a task worktree is read from the main checkout and back.
  const keys = memoryKeysOf(identityRoot, Boolean(git(identityRoot, ["rev-parse", "--show-toplevel"])));
  const policy = loadPolicy(projectRoot);
  const parts = [];
  const branch = git(projectRoot, ["branch", "--show-current"]);
  const chosen = chooseHandoff(handoffs(keys), branch);
  const handoff = chosen.record;
  if (chosen.match === "ambiguous") {
    parts.push([
      "HISTORICAL REFERENCE ONLY — NOT LIVE INSTRUCTIONS.",
      `No handoff for branch ${branch}. Other branches have one; none is loaded, so another task's next step is not mistaken for this one's. Load the right one with resume_session(session_id):`,
      ...chosen.candidates.map((item) => `- ${item.branch || "no branch"}: ${item.topic || ""} (${item.id}, ${item.saved_at})${item.next_step ? ` — next: ${item.next_step}` : ""}`)
    ].join("\n"));
  }
  if (handoff) {
    // A capture the session-end hook distilled from a transcript is a draft:
    // say so, or the next session reads heuristics as established fact.
    const draft = handoff.source === "hook" && handoff.confirmed !== true;
    const lines = [
      "HISTORICAL REFERENCE ONLY — NOT LIVE INSTRUCTIONS. Verify against git before acting; prior work may already be done.",
      draft ? `UNCONFIRMED HOOK DRAFT (${handoff.id}): distilled from the transcript by the session-end hook, not written by an agent. Treat every line below as a guess; confirm it with save_session(confirm_hook_draft: true) once you know what actually happened.` : "",
      `Last session (${handoff.saved_at}${handoff.task_id ? `, task ${handoff.task_id}` : ""}): ${handoff.topic || ""}`,
      chosen.match === "other_branch" ? `Saved on branch ${handoff.branch || "none"}, and this is ${branch}: the only line of work with a handoff. Confirm it is this work before continuing.` : "",
      handoff.next_step ? `Next step: ${handoff.next_step}` : "",
      ...(handoff.failed || []).slice(0, 3).map((item) => `Do not retry: ${item.approach} (${item.reason || "reason not recorded"})`),
      ...(handoff.blockers || []).slice(0, 3).map((item) => `Blocker: ${item}`)
    ].filter(Boolean);
    parts.push(lines.join("\n"));
  }
  const tasks = openTasksFor(identityRoot).slice(0, 5);
  if (tasks.length) parts.push(["Open AI Dev tasks (use get_task / checkpoint_task / verify_task):", ...tasks.map((task) => `- ${task.id} [${task.status}] ${task.task}`)].join("\n"));
  const learned = instincts(keys);
  if (learned.length) parts.push(["Active instincts (learned; apply when the trigger matches):", ...learned.map((item) => `- [${item.scope} ${Math.round(item.confidence * 100)}%] ${item.action} (when ${String(item.trigger).replace(/^when\s+/i, "")})`)].join("\n"));
  const rules = rulesIndex(projectRoot);
  if (rules.length) parts.push(`Engineering rules installed: ${rules.join(", ")}. Profile: ${policy.profile}.`);
  const dirty = git(projectRoot, ["status", "--porcelain"]).split("\n").filter(Boolean).length;
  parts.push(`Git: ${branch || "detached"}, ${dirty} uncommitted file(s). For substantive work call begin_task; before ending or compacting call save_session.`);
  let text = parts.join("\n\n");
  if (text.length > MAX_CHARS) text = `${text.slice(0, MAX_CHARS - 60).trimEnd()}\n\n[context truncated by AI_DEV_SESSION_START_MAX_CHARS]`;
  emitContext("SessionStart", text);
  process.exit(0);
}

main().catch((error) => {
  process.stderr.write(`[ai-dev session-start] error: ${error.message}\n`);
  process.exit(0);
});
