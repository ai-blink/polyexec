#!/usr/bin/env node
// SessionStart guard: ensure the polyexec MCP server's runtime deps are present.
// exec-server is ESM ("type":"module") — ESM resolution ignores NODE_PATH, so deps
// MUST live under <plugin-root>/node_modules for dist/index.js's bare imports to resolve.
// Idempotent: skips instantly once @modelcontextprotocol/sdk is installed.
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root =
  process.env.CLAUDE_PLUGIN_ROOT ??
  dirname(dirname(fileURLToPath(import.meta.url)));

const marker = join(root, "node_modules", "@modelcontextprotocol", "sdk", "package.json");
if (existsSync(marker)) process.exit(0); // already installed — fast skip

const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const r = spawnSync(npm, ["install", "--omit=dev", "--no-audit", "--no-fund"], {
  cwd: root,
  stdio: "inherit",
  shell: process.platform === "win32",
});
process.exit(r.status ?? 0);
