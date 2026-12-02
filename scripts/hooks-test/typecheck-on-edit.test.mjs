// typecheck-on-edit.mjs (PostToolUse): after an edit to packages/<pkg>/src/**/*.ts(x), runs
// tsc --noEmit in that package and blocks with the errors if it fails.
//
// Most tests build a fake packages/<pkg> in a temp dir with a stub
// node_modules/.bin/tsc whose output and exit code the test controls, so they are fast
// and don't depend on the real packages. One test at the end runs the real tsc.
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, existsSync, readFileSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { runHook, tempDir, writeFile, REPO_ROOT } from "./helpers.mjs";

const HOOK = "typecheck-on-edit.mjs";

const STUB_TSC = `#!/bin/sh
printf '%s\\n' "$PWD" "$@" > "$FAKE_TSC_LOG"
printf '%s' "$FAKE_TSC_OUTPUT"
exit "\${FAKE_TSC_EXIT:-0}"
`;

let tmp, log;

before(() => {
  tmp = tempDir("hook-tsc-");
  log = join(tmp.dir, "tsc-calls.log");
  for (const pkg of ["auth-ui", "components-ui", "some-new-pkg"]) {
    writeFile(tmp.dir, `packages/${pkg}/src/index.ts`, "export const x = 1;\n");
    const stub = writeFile(tmp.dir, `packages/${pkg}/node_modules/.bin/tsc`, STUB_TSC);
    chmodSync(stub, 0o755);
  }
});

after(() => tmp.cleanup());

function edit(rel, { exit = 0, output = "" } = {}) {
  const file_path = rel.startsWith("/") ? rel : join(tmp.dir, rel);
  return runHook(
    HOOK,
    { hook_event_name: "PostToolUse", tool_name: "Edit", tool_input: { file_path } },
    { env: { FAKE_TSC_LOG: log, FAKE_TSC_EXIT: String(exit), FAKE_TSC_OUTPUT: output } },
  );
}

function tscCall() {
  if (!existsSync(log)) return null;
  const [cwd, ...args] = readFileSync(log, "utf8").trim().split("\n");
  return { cwd, args };
}

function resetLog() {
  writeFile(tmp.dir, "tsc-calls.log", "");
  return () => readFileSync(log, "utf8") !== "";
}

const tsErrors = (n) =>
  Array.from({ length: n }, (_, i) => `src/index.ts(${i + 1},7): error TS2322: Type 'string' is not assignable to type 'number'.`).join("\n");

describe("which edits trigger tsc", () => {
  test(".tsx in packages/<pkg>/src runs tsc in the package root with --noEmit --pretty false", () => {
    resetLog();
    const res = edit("packages/auth-ui/src/components/LoginForm.tsx");
    assert.equal(res.status, 0);
    const call = tscCall();
    assert.ok(call, "tsc was not run");
    assert.equal(call.cwd, join(tmp.dir, "packages/auth-ui"));
    assert.deepEqual(call.args, ["--noEmit", "--pretty", "false"]);
  });

  test(".ts in src runs tsc", () => {
    const ran = resetLog();
    edit("packages/auth-ui/src/index.ts");
    assert.ok(ran());
  });

  for (const rel of [
    "packages/auth-ui/README.md",
    "packages/auth-ui/src/styles.css",
    "packages/auth-ui/package.json",
    "packages/auth-ui/tsup.config.ts", // .ts but not under src/
    "scripts/foo.ts",
  ]) {
    test(`skips ${rel}`, () => {
      const ran = resetLog();
      const res = edit(rel);
      assert.equal(res.status, 0);
      assert.equal(res.stdout, "");
      assert.ok(!ran(), "tsc should not have run");
    });
  }
});

describe("tsc result handling", () => {
  test("passing tsc is silent", () => {
    const res = edit("packages/auth-ui/src/index.ts", { exit: 0, output: "" });
    assert.equal(res.status, 0);
    assert.equal(res.stdout, "");
  });

  test("failing tsc blocks with the errors and the edited file", () => {
    const file = "packages/auth-ui/src/index.ts";
    const res = edit(file, { exit: 2, output: tsErrors(2) });
    assert.equal(res.status, 0);
    assert.equal(res.json.decision, "block");
    assert.match(res.json.reason, /tsc --noEmit failed in packages\/auth-ui/);
    assert.ok(res.json.reason.includes(join(tmp.dir, file)));
    assert.match(res.json.reason, /error TS2322/);
    assert.match(res.json.reason, /Fix these type errors\./);
    assert.equal(res.json.systemMessage, "tsc: 2 errors in auth-ui");
  });

  test("one error uses the singular", () => {
    const res = edit("packages/auth-ui/src/index.ts", { exit: 2, output: tsErrors(1) });
    assert.equal(res.json.systemMessage, "tsc: 1 error in auth-ui");
  });

  test("failure without TSxxxx lines says 'some errors'", () => {
    const res = edit("packages/auth-ui/src/index.ts", { exit: 1, output: "error: cannot find tsconfig" });
    assert.equal(res.json.decision, "block");
    assert.equal(res.json.systemMessage, "tsc: some errors in auth-ui");
  });

  test("output is cut at 40 lines with a count of the rest", () => {
    const res = edit("packages/auth-ui/src/index.ts", { exit: 2, output: tsErrors(50) });
    assert.match(res.json.reason, /… 10 more lines/);
    assert.ok(res.json.reason.includes("src/index.ts(40,7)"));
    assert.ok(!res.json.reason.includes("src/index.ts(41,7)"));
    assert.equal(res.json.systemMessage, "tsc: 50 errors in auth-ui");
  });
});

describe("dependents note", () => {
  test("components-ui failure lists all its dependents and the build command", () => {
    const res = edit("packages/components-ui/src/index.ts", { exit: 2, output: tsErrors(1) });
    assert.match(res.json.reason, /dependents \(auth-ui, navigation-ui, user-profile-ui, demo-app\)/);
    assert.match(res.json.reason, /pnpm --filter @mansi-manhas\/components-ui build/);
  });

  test("auth-ui failure lists demo-app", () => {
    const res = edit("packages/auth-ui/src/index.ts", { exit: 2, output: tsErrors(1) });
    assert.match(res.json.reason, /dependents \(demo-app\)/);
  });

  test("a package with no known dependents gets no note", () => {
    const res = edit("packages/some-new-pkg/src/index.ts", { exit: 2, output: tsErrors(1) });
    assert.equal(res.json.decision, "block");
    assert.doesNotMatch(res.json.reason, /dependents/);
  });
});

describe("robustness", () => {
  test("malformed JSON exits 0 silently", () => {
    const res = runHook(HOOK, "{oops");
    assert.equal(res.status, 0);
    assert.equal(res.stdout, "");
  });

  test("missing file_path exits 0 silently", () => {
    const res = runHook(HOOK, { tool_name: "Edit", tool_input: {} });
    assert.equal(res.status, 0);
    assert.equal(res.stdout, "");
  });
});

describe("with the real TypeScript compiler", () => {
  const realTsc = join(REPO_ROOT, "node_modules", ".bin", "tsc");

  test("a real type error is reported", { skip: !existsSync(realTsc) && "root typescript not installed" }, () => {
    const t = tempDir("hook-real-tsc-");
    try {
      const pkg = join(t.dir, "packages", "auth-ui");
      writeFile(pkg, "tsconfig.json", JSON.stringify({ compilerOptions: { strict: true, noEmit: true }, include: ["src"] }));
      const file = writeFile(pkg, "src/bad.ts", 'const n: number = "not a number";\nexport default n;\n');
      writeFile(pkg, "node_modules/.bin/.keep");
      symlinkSync(realTsc, join(pkg, "node_modules", ".bin", "tsc"));

      const bad = runHook(HOOK, { tool_name: "Edit", tool_input: { file_path: file } });
      assert.equal(bad.json?.decision, "block", bad.stdout + bad.stderr);
      assert.match(bad.json.reason, /error TS2322/);

      writeFile(pkg, "src/bad.ts", "const n: number = 1;\nexport default n;\n");
      const good = runHook(HOOK, { tool_name: "Edit", tool_input: { file_path: file } });
      assert.equal(good.status, 0);
      assert.equal(good.stdout, "");
    } finally {
      t.cleanup();
    }
  });
});
