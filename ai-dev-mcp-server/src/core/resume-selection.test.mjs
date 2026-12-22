import assert from "node:assert/strict";
import test from "node:test";
import { chooseResumeSession, resumeCandidate } from "./resume-selection.mjs";

const payments = { id: "s-pay", saved_at: "2026-11-28T09:00:00.000Z", branch: "payments", topic: "Payments", next_step: "fix the webhook test", worked: [{ item: "parser", evidence: "npm test ok" }] };
const reports = { id: "s-rep", saved_at: "2026-11-28T10:00:00.000Z", branch: "reports", topic: "Reports", next_step: "fix the CSV test", worked: [] };
const olderPayments = { ...payments, id: "s-pay-old", saved_at: "2026-11-27T09:00:00.000Z" };
// Newest first, as SessionStore.list returns them.
const both = [reports, payments, olderPayments];

test("a resume loads the newest handoff of the branch it runs on, not the newest overall", () => {
  const onPayments = chooseResumeSession(both, { branch: "payments" });
  assert.equal(onPayments.match, "branch");
  assert.equal(onPayments.record.id, "s-pay", "a newer reports handoff must not win on the payments branch");
  assert.equal(chooseResumeSession(both, { branch: "reports" }).record.id, "s-rep");
});

test("with handoffs from several other branches nothing is guessed: each branch's newest is a candidate", () => {
  const onMain = chooseResumeSession(both, { branch: "main" });
  assert.equal(onMain.match, "ambiguous");
  assert.equal(onMain.record, null);
  assert.deepEqual(onMain.candidates.map((item) => item.id), ["s-rep", "s-pay"], "one per branch, newest first");
  assert.equal(onMain.candidates[1].last_verified, "parser — npm test ok");
  assert.equal(onMain.candidates[0].last_verified, "");
});

test("a single other line of work still resumes — flagged as another branch's", () => {
  const fromCheckout = chooseResumeSession([payments, olderPayments], { branch: "main" });
  assert.equal(fromCheckout.match, "other_branch");
  assert.equal(fromCheckout.record.id, "s-pay");
});

test("without a current branch the newest handoff is loaded, and no handoff is no handoff", () => {
  assert.equal(chooseResumeSession(both, { branch: "" }).match, "latest");
  assert.equal(chooseResumeSession(both).record.id, "s-rep");
  assert.deepEqual(chooseResumeSession([], { branch: "main" }), { record: null, match: "none", branch: "main", candidates: [] });
  assert.equal(chooseResumeSession(null).match, "none");
});

test("records saved without a branch form a line of their own", () => {
  const unbranched = { ...reports, id: "s-none", branch: "" };
  assert.equal(chooseResumeSession([unbranched], { branch: "main" }).match, "other_branch");
  assert.equal(chooseResumeSession([unbranched, payments], { branch: "main" }).match, "ambiguous");
});

test("a candidate names the newest verified step and tolerates missing fields", () => {
  const record = { worked: [{ item: "a", evidence: "first" }, { item: "b", evidence: "" }, { item: "c", evidence: "third" }] };
  assert.equal(resumeCandidate(record).last_verified, "c — third");
  assert.deepEqual(resumeCandidate({}), { id: "", saved_at: "", branch: "", worktree: "", topic: "", next_step: "", last_verified: "" });
});
