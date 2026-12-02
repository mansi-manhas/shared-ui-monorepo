#!/usr/bin/env node
// PostToolUse (Edit|Write|MultiEdit): typecheck the package whose src/ was just edited
// and feed tsc errors back to Claude. Silent on success.
import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";

const MAX_LINES = 40;
const DEPENDENTS = {
  "components-ui": ["auth-ui", "navigation-ui", "user-profile-ui", "demo-app"],
  "auth-ui": ["demo-app"],
  "navigation-ui": ["demo-app"],
  "user-profile-ui": ["demo-app"],
};

let input;
try {
  input = JSON.parse(readFileSync(0, "utf8"));
} catch {
  process.exit(0);
}

const filePath = input?.tool_input?.file_path ?? "";
if (!/\.tsx?$/.test(filePath)) process.exit(0);

// Resolve the package root from the file path itself so this works in worktrees too.
const m = filePath.match(/^(.*\/packages\/([^/]+))\/src\//);
if (!m) process.exit(0);
const [, pkgRoot, pkg] = m;

const localTsc = join(pkgRoot, "node_modules", ".bin", "tsc");
const cmd = existsSync(localTsc) ? localTsc : "npx";
const args = existsSync(localTsc) ? ["--noEmit", "--pretty", "false"] : ["tsc", "--noEmit", "--pretty", "false"];

const res = spawnSync(cmd, args, { cwd: pkgRoot, encoding: "utf8", timeout: 55_000 });
if (res.status === 0) process.exit(0);

const out = `${res.stdout ?? ""}${res.stderr ?? ""}`.trim();
const lines = out.split("\n");
const errorCount = lines.filter((l) => /error TS\d+/.test(l)).length;
const shown = lines.slice(0, MAX_LINES).join("\n");
const more = lines.length > MAX_LINES ? `\n… ${lines.length - MAX_LINES} more lines` : "";

let reason = `tsc --noEmit failed in packages/${pkg} after editing ${filePath}:\n\n${shown}${more}\n\nFix these type errors.`;
const deps = DEPENDENTS[pkg];
if (deps) {
  reason += `\n\nNote: dependents (${deps.join(", ")}) read ${pkg}/dist, not src. If you changed exports, run \`pnpm --filter @mansi-manhas/${pkg} build\` and typecheck them.`;
}

process.stdout.write(
  JSON.stringify({
    decision: "block",
    reason,
    systemMessage: `tsc: ${errorCount || "some"} error${errorCount === 1 ? "" : "s"} in ${pkg}`,
  }),
);
process.exit(0);
