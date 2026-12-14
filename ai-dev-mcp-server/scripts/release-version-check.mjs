#!/usr/bin/env node
/**
 * A release tag has to name the version it ships. The release workflows build
 * the app and the server from their package.json, so a tag `v3.0.1` pushed on
 * a commit whose packages still say 3.0.0 would put a `3.0.0` installer on the
 * `v3.0.1` release — and electron-updater, which compares versions, would
 * offer people an update to what they already have.
 *
 * Usage: node ai-dev-mcp-server/scripts/release-version-check.mjs <tag>
 *
 * It fails, naming every file that disagrees, when the tag is not `v` plus
 * the version of the server's and the app's package.json and of their
 * lockfiles. Run on a version tag before anything is built.
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** The files whose version a release carries, relative to the repository root. */
export const VERSIONED_FILES = [
  "ai-dev-mcp-server/package.json",
  "ai-dev-mcp-server/package-lock.json",
  "desktop/package.json",
  "desktop/package-lock.json"
];

/**
 * The versions a file states: a package.json's `version`; a lockfile's
 * `version` and its root package's.
 *
 * @param {string} name
 * @param {object} document
 * @returns {Array<{ file: string, field: string, version: string }>}
 */
export function statedVersions(name, document) {
  const stated = [{ file: name, field: "version", version: String(document?.version ?? "") }];
  if (name.endsWith("package-lock.json")) stated.push({ file: name, field: 'packages[""].version', version: String(document?.packages?.[""]?.version ?? "") });
  return stated;
}

/**
 * Every stated version that is not the tag's.
 *
 * @param {string} tag - `v3.0.0`, `v3.1.0-rc.1`, or `refs/tags/v3.0.0`.
 * @param {Array<{ file: string, field: string, version: string }>} stated
 * @returns {{ version: string, mismatches: Array<{ file: string, field: string, version: string }>, error?: string }}
 */
export function releaseVersionMismatches(tag, stated) {
  const name = String(tag || "").replace(/^refs\/tags\//, "");
  if (!/^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(name)) {
    return { version: "", mismatches: [], error: `"${name}" is not a release tag (vX.Y.Z or vX.Y.Z-pre).` };
  }
  const version = name.slice(1);
  return { version, mismatches: stated.filter((item) => item.version !== version) };
}

function main(argv) {
  const tag = argv[0] || process.env.GITHUB_REF_NAME || "";
  const stated = VERSIONED_FILES.flatMap((name) => statedVersions(name, JSON.parse(fs.readFileSync(path.join(repositoryRoot, name), "utf8"))));
  const result = releaseVersionMismatches(tag, stated);
  if (result.error) {
    process.stderr.write(`${result.error}\n`);
    return 2;
  }
  if (result.mismatches.length) {
    process.stderr.write(`Tag v${result.version} does not match the version it would ship:\n${result.mismatches.map((item) => `  ${item.file} ${item.field}: ${item.version || "(none)"}`).join("\n")}\nSet the versions (npm version in both packages) or tag the version they say.\n`);
    return 1;
  }
  process.stdout.write(`Tag v${result.version} matches ${VERSIONED_FILES.join(", ")}.\n`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
