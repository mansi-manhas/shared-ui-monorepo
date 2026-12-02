#!/usr/bin/env node
// Stop: if a published package's src/ changed (vs. the merge-base with main, including
// uncommitted and untracked files) and no new/modified changeset names that package,
// tell Claude to add one. Test-only changes and demo-app are ignored.
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const PUBLISHED = ["components-ui", "auth-ui", "navigation-ui", "user-profile-ui"];
const SCOPE = "@mansi-manhas";

let input;
try {
  input = JSON.parse(readFileSync(0, "utf8"));
} catch {
  process.exit(0);
}

// Already blocked once in this stop cycle: let Claude stop rather than loop.
if (input?.stop_hook_active) process.exit(0);

const cwd = input?.cwd || process.cwd();
const git = (...args) =>
  execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
const lines = (s) => (s ? s.split("\n").filter(Boolean) : []);

let root, base;
try {
  root = git("rev-parse", "--show-toplevel");
  base = git("merge-base", "HEAD", "main");
} catch {
  process.exit(0); // not a git repo, or no main branch
}

let changed, untracked, changesetDiff;
try {
  changed = lines(git("diff", "--name-only", base));
  untracked = lines(git("ls-files", "--others", "--exclude-standard"));
  changesetDiff = lines(git("diff", "--name-only", "--diff-filter=AM", base, "--", ".changeset"));
} catch {
  process.exit(0);
}

const isTest = (p) => /\/test\//.test(p) || /\.(test|spec)\.[cm]?[jt]sx?$/.test(p);

const changedPkgs = new Set();
for (const p of [...changed, ...untracked]) {
  const m = p.match(/^packages\/([^/]+)\/src\//);
  if (m && PUBLISHED.includes(m[1]) && !isTest(p)) changedPkgs.add(m[1]);
}
if (changedPkgs.size === 0) process.exit(0);

const isChangeset = (p) => /^\.changeset\/[^/]+\.md$/.test(p) && !p.endsWith("/README.md");
const changesetFiles = [...new Set([...changesetDiff, ...untracked].filter(isChangeset))];

const covered = new Set();
for (const f of changesetFiles) {
  const abs = join(root, f);
  if (!existsSync(abs)) continue;
  const fm = readFileSync(abs, "utf8").match(/^---\s*\n([\s\S]*?)\n---/);
  if (!fm) continue;
  for (const m of fm[1].matchAll(/["']?@mansi-manhas\/([\w-]+)["']?\s*:/g)) covered.add(m[1]);
}

const missing = [...changedPkgs].filter((p) => !covered.has(p));
if (missing.length === 0) process.exit(0);

const names = missing.map((p) => `${SCOPE}/${p}`).join(", ");
process.stdout.write(
  JSON.stringify({
    decision: "block",
    reason:
      `Source changed in ${names} but no new changeset names ${missing.length === 1 ? "it" : "them"}. ` +
      `Add a .changeset/<descriptive-name>.md (or run \`pnpm changeset\`) following .claude/rules/changesets.md ` +
      `for the bump type and body. If the change truly needs no release (e.g. internal-only refactor with no shipped effect), say so to the user instead.`,
  }),
);
process.exit(0);
