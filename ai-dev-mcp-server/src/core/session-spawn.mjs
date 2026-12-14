import { spawn as spawnChild, spawnSync as spawnChildSync } from "node:child_process";

// Node 24.24 can read the native environment directly when env is omitted.
// Snapshot the daemon's session-scoped process.env at the call site instead.
// Explicit environments (including an empty environment) must stay isolated.

/** @type {typeof import("node:child_process").spawn} */
export function spawn(command, args, options = {}) {
  return spawnChild(command, args, { ...options, env: options.env ?? { ...process.env } });
}

/** @type {typeof import("node:child_process").spawnSync} */
export function spawnSync(command, args, options = {}) {
  return spawnChildSync(command, args, { ...options, env: options.env ?? { ...process.env } });
}
