// session-context.mjs (SessionStart): prints git status and the pending changesets
// (file → package: bump) so they land in Claude's context at the start of a session.
import { test, describe, afterEach } from "node:test";
import assert from "node:assert/strict";
import { runHook, gitRepo, tempDir } from "./helpers.mjs";

const HOOK = "session-context.mjs";

const cleanups = [];
afterEach(() => {
  while (cleanups.length) cleanups.pop()();
});

function repoWith(files) {
  const r = gitRepo(files);
  cleanups.push(r.cleanup);
  return r;
}

const start = (cwd, extra = {}) => runHook(HOOK, { hook_event_name: "SessionStart", source: "startup", cwd, ...extra });

describe("git status section", () => {
  test("shows branch and changed files", () => {
    const repo = repoWith({ ".changeset/README.md": "x", "a.txt": "1" });
    repo.write("a.txt", "2");
    repo.write("new.txt", "n");
    const res = start(repo.dir);
    assert.equal(res.status, 0);
    assert.match(res.stdout, /^## git status\n## main\n/);
    assert.match(res.stdout, /^ M a\.txt$/m);
    assert.match(res.stdout, /^\?\? new\.txt$/m);
  });

  test("caps status at 25 lines and counts the rest", () => {
    const repo = repoWith({ ".changeset/README.md": "x" });
    for (let i = 0; i < 30; i++) repo.write(`f${String(i).padStart(2, "0")}.txt`, "x");
    const res = start(repo.dir);
    // 1 branch line + 30 files = 31 lines → 25 shown, 6 more
    assert.match(res.stdout, /^… 6 more$/m);
    assert.match(res.stdout, /^\?\? f23\.txt$/m);
    assert.doesNotMatch(res.stdout, /f24\.txt/);
  });

  test("outside a git repo says so", () => {
    const t = tempDir();
    cleanups.push(t.cleanup);
    const res = start(t.dir);
    assert.equal(res.status, 0);
    assert.match(res.stdout, /## git status\n\(not a git repository\)/);
  });
});

describe("pending changesets section", () => {
  test("lists each changeset with its packages and bumps, sorted, README excluded", () => {
    const repo = repoWith({
      ".changeset/README.md": "# readme\n",
      ".changeset/config.json": "{}\n",
      ".changeset/zeta.md": "---\n'@mansi-manhas/auth-ui': patch\n---\n\nFix.\n",
      ".changeset/alpha.md":
        '---\n"@mansi-manhas/components-ui": minor\n"@mansi-manhas/navigation-ui": patch\n---\n\nAdd.\n',
    });
    const res = start(repo.dir);
    const section = res.stdout.split("## Pending changesets\n")[1];
    assert.equal(
      section,
      [
        "- alpha.md → @mansi-manhas/components-ui: minor, @mansi-manhas/navigation-ui: patch",
        "- zeta.md → @mansi-manhas/auth-ui: patch",
        "",
      ].join("\n"),
    );
    assert.doesNotMatch(res.stdout, /README|config\.json/);
  });

  test("unquoted keys and major bumps are read", () => {
    const repo = repoWith({ ".changeset/x.md": "---\n@mansi-manhas/auth-ui: major\n---\n" });
    assert.match(start(repo.dir).stdout, /- x\.md → @mansi-manhas\/auth-ui: major/);
  });

  test("a changeset without front matter shows (no packages)", () => {
    const repo = repoWith({ ".changeset/odd.md": "just text\n" });
    assert.match(start(repo.dir).stdout, /- odd\.md → \(no packages\)/);
  });

  test("an empty-release changeset shows (no packages)", () => {
    const repo = repoWith({ ".changeset/empty.md": "---\n---\n\nNothing to release.\n" });
    assert.match(start(repo.dir).stdout, /- empty\.md → \(no packages\)/);
  });

  test("only README.md → (none)", () => {
    const repo = repoWith({ ".changeset/README.md": "x" });
    assert.match(start(repo.dir).stdout, /## Pending changesets\n\(none\)\n$/);
  });

  test("no .changeset directory says so", () => {
    const repo = repoWith({ "a.txt": "1" });
    assert.match(start(repo.dir).stdout, /## Pending changesets\n\(no \.changeset directory\)\n$/);
  });

  test("reads .changeset from the repo root when started in a subfolder", () => {
    const repo = repoWith({
      ".changeset/x.md": "---\n'@mansi-manhas/auth-ui': patch\n---\n",
      "packages/auth-ui/src/index.ts": "export {};\n",
    });
    const res = start(`${repo.dir}/packages/auth-ui`);
    assert.match(res.stdout, /- x\.md → @mansi-manhas\/auth-ui: patch/);
  });
});

describe("input handling", () => {
  test("malformed JSON falls back to CLAUDE_PROJECT_DIR", () => {
    const repo = repoWith({ ".changeset/x.md": "---\n'@mansi-manhas/auth-ui': patch\n---\n" });
    const res = runHook(HOOK, "not json", { env: { CLAUDE_PROJECT_DIR: repo.dir } });
    assert.equal(res.status, 0);
    assert.match(res.stdout, /## main/);
    assert.match(res.stdout, /- x\.md → @mansi-manhas\/auth-ui: patch/);
  });

  test("output is plain text, not JSON", () => {
    const repo = repoWith({ ".changeset/README.md": "x" });
    const res = start(repo.dir);
    assert.equal(res.json, null);
    assert.ok(res.stdout.endsWith("\n"));
  });
});
