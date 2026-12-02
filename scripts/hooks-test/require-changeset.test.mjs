// require-changeset.mjs (Stop): blocks stopping when a published package's src/ changed
// since the merge-base with main and no new or modified changeset names that package.
// Each test runs the hook against a throwaway git repo.
import { test, describe, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { runHook, gitRepo, tempDir } from "./helpers.mjs";

const HOOK = "require-changeset.mjs";

const BASE_FILES = {
  ".changeset/README.md": "# Changesets\n",
  ".changeset/config.json": "{}\n",
  "packages/components-ui/src/index.ts": "export {};\n",
  "packages/auth-ui/src/index.ts": "export {};\n",
  "packages/navigation-ui/src/index.ts": "export {};\n",
  "packages/user-profile-ui/src/index.ts": "export {};\n",
  "packages/demo-app/src/main.tsx": "export {};\n",
};

const changeset = (entries, body = "Something changed.") =>
  `---\n${Object.entries(entries)
    .map(([k, v]) => `${k}: ${v}`)
    .join("\n")}\n---\n\n${body}\n`;

let repo;

beforeEach(() => {
  repo = gitRepo(BASE_FILES);
  repo.git("checkout", "-q", "-b", "scratch");
});

afterEach(() => repo.cleanup());

const stop = (extra = {}) => runHook(HOOK, { hook_event_name: "Stop", cwd: repo.dir, ...extra });

function assertPasses(res) {
  assert.equal(res.status, 0);
  assert.equal(res.stdout, "", `expected no block, got: ${res.stdout}`);
}

function assertBlocks(res, ...pkgs) {
  assert.equal(res.status, 0);
  assert.ok(res.json, `expected a block, got: ${JSON.stringify(res.stdout)}`);
  assert.equal(res.json.decision, "block");
  for (const p of pkgs) assert.ok(res.json.reason.includes(`@mansi-manhas/${p}`), `reason should name ${p}: ${res.json.reason}`);
  return res.json.reason;
}

describe("when nothing needs a changeset", () => {
  test("clean branch passes", () => {
    assertPasses(stop());
  });

  test("test-only changes pass (test/ folder, .test.tsx, .spec.ts)", () => {
    repo.write("packages/auth-ui/src/components/test/LoginForm.test.tsx", "// t\n");
    repo.write("packages/auth-ui/src/utils.spec.ts", "// t\n");
    repo.write("packages/navigation-ui/src/components/test/helpers.ts", "// helper in test/\n");
    assertPasses(stop());
  });

  test("demo-app changes pass", () => {
    repo.write("packages/demo-app/src/main.tsx", "export const changed = true;\n");
    assertPasses(stop());
  });

  test("changes outside src/ pass (README, package.json)", () => {
    repo.write("packages/auth-ui/README.md", "# docs\n");
    repo.write("packages/auth-ui/package.json", "{}\n");
    assertPasses(stop());
  });
});

describe("when a published package's src changed", () => {
  test("an uncommitted edit blocks and names the package", () => {
    repo.write("packages/auth-ui/src/index.ts", "export const a = 1;\n");
    const reason = assertBlocks(stop(), "auth-ui");
    assert.match(reason, /no new changeset names it\./);
  });

  test("a committed edit on the branch blocks", () => {
    repo.write("packages/auth-ui/src/index.ts", "export const a = 1;\n");
    repo.commitAll();
    assertBlocks(stop(), "auth-ui");
  });

  test("a new untracked src file blocks", () => {
    repo.write("packages/navigation-ui/src/components/NewThing.tsx", "export {};\n");
    assertBlocks(stop(), "navigation-ui");
  });

  test("a deleted src file blocks", () => {
    repo.git("rm", "-q", "packages/user-profile-ui/src/index.ts");
    assertBlocks(stop(), "user-profile-ui");
  });

  for (const pkg of ["components-ui", "auth-ui", "navigation-ui", "user-profile-ui"]) {
    test(`${pkg} is treated as published`, () => {
      repo.write(`packages/${pkg}/src/index.ts`, "export const a = 1;\n");
      assertBlocks(stop(), pkg);
    });
  }

  test("two packages missing: both named, plural wording", () => {
    repo.write("packages/auth-ui/src/index.ts", "export const a = 1;\n");
    repo.write("packages/components-ui/src/index.ts", "export const a = 1;\n");
    const reason = assertBlocks(stop(), "auth-ui", "components-ui");
    assert.match(reason, /no new changeset names them\./);
  });
});

describe("changeset coverage", () => {
  beforeEach(() => repo.write("packages/auth-ui/src/index.ts", "export const a = 1;\n"));

  test("an untracked changeset naming the package passes", () => {
    repo.write(".changeset/auth-fix.md", changeset({ "'@mansi-manhas/auth-ui'": "patch" }));
    assertPasses(stop());
  });

  test("a committed changeset on the branch passes", () => {
    repo.write(".changeset/auth-fix.md", changeset({ '"@mansi-manhas/auth-ui"': "minor" }));
    repo.commitAll();
    assertPasses(stop());
  });

  test("an unquoted package key is recognised", () => {
    repo.write(".changeset/auth-fix.md", changeset({ "@mansi-manhas/auth-ui": "patch" }));
    assertPasses(stop());
  });

  test("a changeset for a different package still blocks", () => {
    repo.write(".changeset/nav.md", changeset({ "'@mansi-manhas/navigation-ui'": "patch" }));
    assertBlocks(stop(), "auth-ui");
  });

  test("a changeset covering one of two packages names only the missing one", () => {
    repo.write("packages/components-ui/src/index.ts", "export const a = 1;\n");
    repo.write(".changeset/auth.md", changeset({ "'@mansi-manhas/auth-ui'": "patch" }));
    const reason = assertBlocks(stop(), "components-ui");
    assert.ok(!reason.includes("@mansi-manhas/auth-ui"), reason);
  });

  test("one changeset naming several packages covers all of them", () => {
    repo.write("packages/components-ui/src/index.ts", "export const a = 1;\n");
    repo.write(
      ".changeset/both.md",
      changeset({ "'@mansi-manhas/auth-ui'": "patch", "'@mansi-manhas/components-ui'": "minor" }),
    );
    assertPasses(stop());
  });

  test("a changeset that already existed on main does not count", () => {
    repo.git("checkout", "-q", "main");
    repo.write(".changeset/old.md", changeset({ "'@mansi-manhas/auth-ui'": "patch" }));
    repo.commitAll("old changeset on main");
    repo.git("checkout", "-q", "-B", "scratch2");
    repo.write("packages/auth-ui/src/index.ts", "export const a = 2;\n");
    assertBlocks(stop(), "auth-ui");
  });

  test("editing an existing changeset to name the package counts", () => {
    repo.git("checkout", "-q", "main");
    repo.write(".changeset/old.md", changeset({ "'@mansi-manhas/navigation-ui'": "patch" }));
    repo.commitAll("old changeset on main");
    repo.git("checkout", "-q", "-B", "scratch2");
    repo.write("packages/auth-ui/src/index.ts", "export const a = 2;\n");
    repo.write(".changeset/old.md", changeset({ "'@mansi-manhas/navigation-ui'": "patch", "'@mansi-manhas/auth-ui'": "patch" }));
    assertPasses(stop());
  });

  test("a package named only in the body, not the front matter, does not count", () => {
    repo.write(".changeset/x.md", changeset({ "'@mansi-manhas/navigation-ui'": "patch" }, "Also @mansi-manhas/auth-ui: tweaks."));
    assertBlocks(stop(), "auth-ui");
  });

  test("a changeset without front matter does not count", () => {
    repo.write(".changeset/x.md", "'@mansi-manhas/auth-ui': patch\n");
    assertBlocks(stop(), "auth-ui");
  });

  test("editing .changeset/README.md does not count", () => {
    repo.write(".changeset/README.md", changeset({ "'@mansi-manhas/auth-ui'": "patch" }));
    assertBlocks(stop(), "auth-ui");
  });

  test("a changeset in a subfolder does not count", () => {
    repo.write(".changeset/nested/x.md", changeset({ "'@mansi-manhas/auth-ui'": "patch" }));
    assertBlocks(stop(), "auth-ui");
  });
});

describe("loop guard and robustness", () => {
  test("stop_hook_active: true exits 0 even when it would otherwise block", () => {
    repo.write("packages/auth-ui/src/index.ts", "export const a = 1;\n");
    assertBlocks(stop(), "auth-ui"); // sanity: it would block
    assertPasses(stop({ stop_hook_active: true }));
  });

  test("works on main itself (only uncommitted changes count)", () => {
    repo.git("checkout", "-q", "main");
    assertPasses(stop());
    repo.write("packages/auth-ui/src/index.ts", "export const a = 1;\n");
    assertBlocks(stop(), "auth-ui");
  });

  test("not a git repository exits 0 silently", () => {
    const t = tempDir();
    try {
      assertPasses(runHook(HOOK, { cwd: t.dir }, { cwd: t.dir }));
    } finally {
      t.cleanup();
    }
  });

  test("a repo with no main branch exits 0 silently", () => {
    repo.git("branch", "-q", "-m", "main", "trunk");
    repo.write("packages/auth-ui/src/index.ts", "export const a = 1;\n");
    assertPasses(stop());
  });

  test("malformed JSON exits 0 silently", () => {
    assertPasses(runHook(HOOK, "nope", { cwd: repo.dir }));
  });
});
