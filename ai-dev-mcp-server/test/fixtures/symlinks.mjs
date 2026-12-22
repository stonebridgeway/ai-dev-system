import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Developer Mode permits unprivileged symlinks on Windows. Probe the same
// temporary volume as the tests, since the filesystem must support them too.
function symlinkSkipReason() {
  if (process.platform !== "win32") return false;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ai-dev-link-check-"));
  try {
    fs.symlinkSync("target", path.join(dir, "link"), "file");
    return false;
  } catch (error) {
    if (!["EPERM", "EACCES", "ENOTSUP"].includes(error.code)) throw error;
    return `Creating a temporary symlink failed (${error.code}). Check Developer Mode and volume support.`;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

export const skipSymlinks = symlinkSkipReason();
