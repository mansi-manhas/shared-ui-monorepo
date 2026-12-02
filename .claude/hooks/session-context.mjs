#!/usr/bin/env node
// SessionStart: print git status and pending changesets into Claude's context.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const MAX_STATUS_LINES = 25;

let input = {};
try {
  input = JSON.parse(readFileSync(0, "utf8"));
} catch {}

const cwd = input?.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd();
const git = (...args) =>
  execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();

const out = [];

let root = cwd;
try {
  root = git("rev-parse", "--show-toplevel");
  const status = git("status", "-sb").split("\n");
  out.push("## git status");
  out.push(...status.slice(0, MAX_STATUS_LINES));
  if (status.length > MAX_STATUS_LINES) out.push(`… ${status.length - MAX_STATUS_LINES} more`);
} catch {
  out.push("## git status\n(not a git repository)");
}

const dir = join(root, ".changeset");
out.push("", "## Pending changesets");
if (existsSync(dir)) {
  const files = readdirSync(dir).filter((f) => f.endsWith(".md") && f !== "README.md").sort();
  if (files.length === 0) out.push("(none)");
  for (const f of files) {
    const fm = readFileSync(join(dir, f), "utf8").match(/^---\s*\n([\s\S]*?)\n---/);
    const entries = fm
      ? [...fm[1].matchAll(/["']?(@[\w-]+\/[\w-]+)["']?\s*:\s*["']?(\w+)/g)].map((m) => `${m[1]}: ${m[2]}`)
      : [];
    out.push(`- ${f} → ${entries.join(", ") || "(no packages)"}`);
  }
} else {
  out.push("(no .changeset directory)");
}

process.stdout.write(out.join("\n") + "\n");
