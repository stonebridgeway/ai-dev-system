/**
 * Paths emitted by the project-local defaults of `run_frontend_qa`.
 * Custom screenshot directories and non-runner files remain application changes.
 */
export function isStandardFrontendQaOutputPath(value) {
  const normalized = String(value || "").replaceAll("\\", "/").replace(/^\.\/+/, "").toLowerCase();
  if (normalized === ".ai-dev/frontend-qa-report.md") return true;
  return /^\.ai-dev\/frontend-qa\/\d{4}-\d{2}-\d{2}t\d{2}-\d{2}-\d{2}-\d{3}z\/(?:visual-diffs\/)?[a-z0-9._-]+__[a-z0-9._-]+__[a-z0-9._-]+\.png$/.test(normalized);
}

export function frontendPreApprovalApplicationChanges(dirtyFiles, managedRoot) {
  const root = String(managedRoot || "").replaceAll("\\", "/");
  return [...new Set((Array.isArray(dirtyFiles) ? dirtyFiles : []).map((value) => String(value || "").trim()).filter(Boolean))]
    .map((value) => value.replaceAll("\\", "/"))
    .filter((value) => !value.startsWith(`${root}/`) && !isStandardFrontendQaOutputPath(value));
}
