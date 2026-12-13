/**
 * Which search index file a vault reads and writes.
 *
 * A runtime home keeps one index directory. Until 3.0 every vault served from
 * it wrote the same `ai-dev-search.sqlite`, and nothing in the file said which
 * vault it was built from: two clients with different `AI_DEV_VAULT_ROOT` took
 * turns rebuilding it, and a search in one vault answered with the notes of
 * the other.
 *
 * The file now belongs to one vault, named by a claim beside it,
 * `ai-dev-search.sqlite.vault`, made in one step that only one process can
 * win; every other vault keeps an index of its own beside it,
 * `ai-dev-search-<12 hex of its root>.sqlite`. An index written before claims
 * existed goes only to the vault it was built from — the one its `meta` names,
 * or, for a 2.x index that names none, the one whose notes are the ones it
 * indexed, untouched or all there with the same content — so after an upgrade
 * the vault that has been using it keeps it, with its vectors, whichever
 * process starts first: a command run from a shell with a vault holding only
 * some of those notes does not take it. A copy of the whole vault cannot be
 * told from it, and takes it only by starting first.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { isGeneratedVaultFile } from "./generated-vault-files.mjs";
import { noteIdentity } from "./search-documents.mjs";
import { loadSqlite, sqliteSupport } from "./search-sqlite.mjs";
import { SEED_HISTORY_FILE, seedHistoryKey } from "./seed-sync.mjs";
import { canonicalFolder } from "./session-env.mjs";

/** The index file a runtime home has always had. */
export const DEFAULT_INDEX_FILE = "ai-dev-search.sqlite";

/** What names the vault an index file belongs to: `<index file><suffix>`. */
export const CLAIM_SUFFIX = ".vault";

/**
 * The vault a claim names, or null when there is no claim or it is unreadable.
 *
 * @param {string} claimFile
 * @returns {string | null} the vault root as it was claimed
 */
function readClaim(claimFile) {
  try {
    const vault = JSON.parse(fs.readFileSync(claimFile, "utf8"))?.vault_root;
    return typeof vault === "string" && vault ? vault : null;
  } catch {
    return null;
  }
}

/** How many times, and how far apart, a claim that is there but unreadable is read again. */
const CLAIM_READ_ATTEMPTS = 20;
const CLAIM_READ_PAUSE_MS = 10;

/**
 * {@link readClaim}, read again for a moment while the file is there but its
 * read failed. A claim is written whole and never removed, so a read that
 * fails on one that exists is transient — on Windows a scanner or the
 * removal of the claim's draft link can refuse the open for a few
 * milliseconds — and taking it as "unreadable" made a starting process name
 * no owner, and the owner itself leave its own index file. Only a claim that
 * stays unreadable is nobody's to share.
 *
 * @param {string} claimFile
 * @returns {string | null}
 */
function readClaimSettled(claimFile) {
  for (let attempt = 1; ; attempt += 1) {
    const vault = readClaim(claimFile);
    if (vault !== null || attempt >= CLAIM_READ_ATTEMPTS || !fs.existsSync(claimFile)) return vault;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, CLAIM_READ_PAUSE_MS);
  }
}

/**
 * Claim `claimFile` for `vaultRoot`, unless another process has: the claim is
 * written whole under another name and then linked into place, which fails
 * when the name exists — so a claim is never seen half written.
 *
 * @returns {"claimed" | "taken" | "unwritable"}
 */
function claim(claimFile, vaultRoot) {
  const body = `${JSON.stringify({ vault_root: vaultRoot, claimed_at: new Date().toISOString() })}\n`;
  const draft = `${claimFile}.${process.pid}-${crypto.randomBytes(4).toString("hex")}.tmp`;
  try {
    fs.mkdirSync(path.dirname(claimFile), { recursive: true });
    fs.writeFileSync(draft, body, { flag: "wx", mode: 0o600 });
  } catch {
    return "unwritable";
  }
  try {
    fs.linkSync(draft, claimFile);
    return "claimed";
  } catch (error) {
    if (error?.code === "EEXIST") return "taken";
    // A file system without hard links: create it exclusively instead.
    try {
      fs.writeFileSync(claimFile, body, { flag: "wx", mode: 0o600 });
      return "claimed";
    } catch (fallback) {
      return fallback?.code === "EEXIST" ? "taken" : "unwritable";
    }
  } finally {
    fs.rmSync(draft, { force: true });
  }
}

/** How many of an index's notes are looked at in a vault to tell whether it was built from it. */
const SAMPLE_NOTES = 200;

/**
 * Windows can preserve timestamps when copying the public seed. A partial
 * match needs evidence beyond files every 2.x installation shipped.
 * @param {string[]} keys - History keys of the matching notes.
 * @returns {boolean}
 */
function hasPersonalNote(keys) {
  try {
    const shipped = new Set(JSON.parse(fs.readFileSync(SEED_HISTORY_FILE, "utf8")).pairs);
    return keys.some((key) => !shipped.has(key));
  } catch {
    // Without the history, do not claim a partial match for another vault.
    return false;
  }
}

/**
 * Which vault an index file not yet claimed was built from, as far as it
 * says: `this`, `another`, or `unknown` — no documents to tell by, or not an
 * index at all, which the search runtime sets aside and builds again.
 *
 * @param {string} file
 * @param {string} vaultRoot
 * @param {(left: string, right: string) => boolean} same
 * @returns {"this" | "another" | "unknown"}
 */
export function indexOrigin(file, vaultRoot, same) {
  return indexOriginDetail(file, vaultRoot, same).verdict;
}

/**
 * {@link indexOrigin} with what it was decided by: the vault the index
 * records, or how many notes of its sample are here with the same content and
 * how many untouched, and the first that is not and why — for a report that
 * has to say why an index was not taken.
 *
 * @returns {{ verdict: "this" | "another" | "unknown", recorded?: string, sampled?: number, identical?: number, unchanged?: number, first?: { path: string, why: string }, error?: string }}
 */
export function indexOriginDetail(file, vaultRoot, same) {
  if (!sqliteSupport().available) return { verdict: "unknown", error: "no SQLite" };
  let db;
  try {
    db = new (loadSqlite().DatabaseSync)(file, { readOnly: true });
    const recorded = db.prepare("SELECT value FROM meta WHERE key = 'vault_root'").get()?.value;
    if (recorded) return { verdict: same(String(recorded), vaultRoot) ? "this" : "another", recorded: String(recorded) };
    // A 2.x index names no vault, only the notes it was built from: their
    // paths, content and modification times. That a path exists says nothing
    // — a vault sharing the skill catalog took the index that way
    // — so only notes count, the sample spread over
    // the table by id, and every note of the sample counts: one missing here
    // counts against, as one changed does. Not the notes the server
    // writes itself — skill and project cards, group notes, dashboards: a
    // clone does not carry them and each generation writes them anew, so
    // they say nothing of whose vault it is.
    const notes = db.prepare("SELECT path, mtime, content_hash FROM documents WHERE source = 'vault-note' ORDER BY id").all()
      .filter((row) => {
        const relative = String(row.path ?? "");
        return relative && !path.isAbsolute(relative) && !path.win32.isAbsolute(relative) && !isGeneratedVaultFile(relative, { ignoreCase: true });
      })
      .slice(0, SAMPLE_NOTES);
    if (!notes.length) return { verdict: "unknown", sampled: 0 };
    let identical = 0;
    let unchanged = 0;
    let missing = false;
    const matchingKeys = [];
    let first;
    for (const row of notes) {
      const note = noteIdentity(vaultRoot, String(row.path));
      if (!note || note.contentHash !== row.content_hash) {
        if (!note) missing = true;
        first ??= { path: String(row.path), why: note ? "content differs" : "missing or unreadable" };
        continue;
      }
      identical += 1;
      matchingKeys.push(seedHistoryKey(String(row.path), note.textHash));
      if (Math.abs(note.mtime - Number(row.mtime)) < 1e-6) unchanged += 1;
      else first ??= { path: String(row.path), why: `modified: ${note.mtime} here, ${row.mtime} in the index` };
    }
    // The vault it was built from: at least half of the sample is the very
    // files it indexed, untouched since — a pull rewrites only what it
    // changes — or every note of it is here with the same content, as after
    // a clone into the same folder or files written again with the same
    // bytes. A vault holding only part of them — a copy of the seed beside
    // notes of the owner's own, a note or two copied over with their times —
    // is another, whichever way they came. A copy of the whole vault cannot be
    // told from it: whichever starts first takes the index, which is right
    // for its notes, and the other builds its own.
    const sameFiles = unchanged * 2 >= notes.length && (!missing || hasPersonalNote(matchingKeys));
    const verdict = sameFiles || identical === notes.length ? "this" : "another";
    return { verdict, sampled: notes.length, identical, unchanged, ...(first ? { first } : {}) };
  } catch (error) {
    return { verdict: "unknown", error: error instanceof Error ? error.message : String(error) };
  } finally {
    db?.close();
  }
}

/**
 * The index file of `vaultRoot` in `dir`.
 *
 * @param {object} options
 * @param {string} options.dir - The index directory (`AI_DEV_SEARCH_INDEX_DIR`, or the runtime home's).
 * @param {string} options.vaultRoot
 * @param {string} [options.platform]
 * @returns {{ path: string, owner: string, reason: "own" | "claimed" | "another-vault" | "unclaimed" }}
 *   `owner`: the vault the default file belongs to, as claimed; `unclaimed`:
 *   no claim could be written here — a read-only directory — so the default
 *   file is used as before.
 */
export function vaultIndexPath({ dir, vaultRoot, platform = process.platform, origin = indexOrigin }) {
  const defaultFile = path.join(dir, DEFAULT_INDEX_FILE);
  const claimFile = `${defaultFile}${CLAIM_SUFFIX}`;
  const mine = canonicalFolder(vaultRoot, platform);
  const same = (left, right) => canonicalFolder(left, platform) === canonicalFolder(right, platform);
  const ownFile = () => path.join(dir, `ai-dev-search-${crypto.createHash("sha256").update(mine).digest("hex").slice(0, 12)}.sqlite`);
  let owner = readClaimSettled(claimFile);
  let reason = "own";
  if (owner === null) {
    // A claim that cannot be read is nobody's to share: the default file stays
    // with whoever wrote it, and this vault keeps its own.
    if (fs.existsSync(claimFile)) return { path: ownFile(), owner: "", reason: "another-vault" };
    // An index from before claims, built from another vault, is left to it.
    if (fs.existsSync(defaultFile) && origin(defaultFile, vaultRoot, same) === "another") {
      return { path: ownFile(), owner: "", reason: "another-vault" };
    }
    const outcome = claim(claimFile, path.resolve(vaultRoot));
    if (outcome === "unwritable") return { path: defaultFile, owner: "", reason: "unclaimed" };
    owner = outcome === "claimed" ? path.resolve(vaultRoot) : readClaimSettled(claimFile);
    if (outcome === "claimed") reason = "claimed";
  }
  if (owner !== null && same(owner, vaultRoot)) return { path: defaultFile, owner, reason };
  return { path: ownFile(), owner: owner ?? "", reason: "another-vault" };
}
