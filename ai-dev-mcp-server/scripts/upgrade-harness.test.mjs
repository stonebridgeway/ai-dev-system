import assert from "node:assert/strict";
import test from "node:test";
import { legacyDockerLauncher } from "./upgrade-harness.mjs";

test("the upgrade check follows the actual 2.x launcher, including PowerShell paths with Cyrillic letters", () => {
  const args = ["-NoProfile", "-ExecutionPolicy", "Bypass"];
  const command = [...args, "-Command", "& $env:AI_DEV_MCP_LAUNCHER"];
  const script = "C:\\Users\\Тест 1\\docker\\run-mcp.ps1";
  assert.equal(legacyDockerLauncher({ args: command, env: { AI_DEV_MCP_LAUNCHER: script } }), script);
  assert.equal(legacyDockerLauncher({ args: command }), "");
  assert.equal(legacyDockerLauncher({ args: [...args, "-File", "D:\\run-mcp.ps1"] }), "D:\\run-mcp.ps1");
  assert.equal(legacyDockerLauncher({ args: ["/opt/docker/run-mcp.sh"] }), "/opt/docker/run-mcp.sh");
});
