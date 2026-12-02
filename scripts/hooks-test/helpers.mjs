// Shared helpers for the hook unit tests: run a hook script the way Claude Code does
// (JSON on stdin, read stdout + exit code) and build throwaway git repos to run it in.
import { spawnSync, execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const HOOKS_DIR = join(REPO_ROOT, ".claude", "hooks");

/**
 * Run a hook script with `input` on stdin. `input` may be an object (sent as JSON)
 * or a raw string (to test malformed input).
 */
export function runHook(name, input, { env = {}, cwd = REPO_ROOT } = {}) {
  const res = spawnSync(process.execPath, [join(HOOKS_DIR, name)], {
    input: typeof input === "string" ? input : JSON.stringify(input),
    encoding: "utf8",
    cwd,
    env: { ...process.env, ...env },
    timeout: 60_000,
  });
  let json = null;
  try {
    json = JSON.parse(res.stdout);
  } catch {}
  return { status: res.status, stdout: res.stdout, stderr: res.stderr, json };
}

/** A fresh temp directory, removed by the returned cleanup function. */
export function tempDir(prefix = "hook-test-") {
  // realpath: on macOS tmpdir() can be a symlink (/tmp → /private/tmp), and tools report the real path.
  const dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)));
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

/** Write `contents` to `root/rel`, creating parent directories. */
export function writeFile(root, rel, contents = "") {
  const abs = join(root, rel);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, contents);
  return abs;
}

/** A temp git repo on `main` with one commit containing `files` ({ relPath: contents }). */
export function gitRepo(files = {}) {
  const { dir, cleanup } = tempDir("hook-git-");
  const git = (...args) =>
    execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  git("init", "-q", "-b", "main");
  git("config", "user.email", "hook-tests@example.invalid");
  git("config", "user.name", "Hook Tests");
  git("config", "commit.gpgsign", "false");
  for (const [rel, contents] of Object.entries(files)) writeFile(dir, rel, contents);
  git("add", "-A");
  git("commit", "-q", "--allow-empty", "-m", "initial");
  const commitAll = (msg = "change") => {
    git("add", "-A");
    git("commit", "-q", "-m", msg);
  };
  return { dir, git, commitAll, write: (rel, c) => writeFile(dir, rel, c), cleanup };
}
