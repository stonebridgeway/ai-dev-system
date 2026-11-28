/**
 * Which saved handoff a resume loads when the caller did not name one.
 *
 * Handoffs are keyed by repository, so every worktree and branch of one clone
 * shares a memory. "The newest record" is then the wrong answer as soon as two
 * tasks run side by side: a person who opens the payments branch in the
 * morning must not be handed the next step of the reports branch someone
 * saved later. The branch a record was saved on decides instead:
 *
 * - a record saved on the current branch wins (the newest of them);
 * - with none, but every record from one other branch, that line of work is
 *   the only one there is — it is loaded, and the caller is told it came from
 *   another branch (a handoff saved in a task worktree still resumes from the
 *   main checkout);
 * - with records from several other branches, nothing is guessed: no record
 *   is loaded and the newest of each branch comes back as a candidate to pick;
 * - with no current branch (no git, a detached HEAD) there is nothing to
 *   match, and the newest record is loaded as before.
 *
 * `hooks/session-start.mjs` keeps a second copy of this rule (the hooks run in
 * other repositories without this package); the two must choose alike.
 *
 * @param {object[]} records - Substantive handoffs, newest first.
 * @param {{ branch?: string }} [current]
 * @returns {{ record: object | null, match: "none" | "latest" | "branch" | "other_branch" | "ambiguous", branch: string, candidates: object[] }}
 */
export function chooseResumeSession(records, { branch = "" } = {}) {
  const list = (Array.isArray(records) ? records : []).filter(Boolean);
  const current = String(branch || "");
  if (!list.length) return { record: null, match: "none", branch: current, candidates: [] };
  if (!current) return { record: list[0], match: "latest", branch: current, candidates: [] };
  const same = list.find((record) => String(record.branch || "") === current);
  if (same) return { record: same, match: "branch", branch: current, candidates: [] };
  const newestPerBranch = [];
  const seen = new Set();
  for (const record of list) {
    const key = String(record.branch || "");
    if (seen.has(key)) continue;
    seen.add(key);
    newestPerBranch.push(record);
  }
  if (newestPerBranch.length === 1) return { record: newestPerBranch[0], match: "other_branch", branch: current, candidates: [] };
  return { record: null, match: "ambiguous", branch: current, candidates: newestPerBranch.slice(0, 5).map(resumeCandidate) };
}

/**
 * What a person needs to tell two handoffs apart: the branch, what it was
 * about, its next step and the last thing it proved with evidence.
 *
 * @param {object} record
 * @returns {{ id: string, saved_at: string, branch: string, worktree: string, topic: string, next_step: string, last_verified: string }}
 */
export function resumeCandidate(record) {
  const verified = [...(record.worked ?? [])].reverse().find((item) => item?.item && item?.evidence);
  return {
    id: String(record.id || ""),
    saved_at: String(record.saved_at || ""),
    branch: String(record.branch || ""),
    worktree: String(record.worktree || ""),
    topic: String(record.topic || ""),
    next_step: String(record.next_step || ""),
    last_verified: verified ? `${verified.item} — ${verified.evidence}` : ""
  };
}
