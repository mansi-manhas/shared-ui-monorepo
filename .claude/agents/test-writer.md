---
name: test-writer
description: Writes Vitest + React Testing Library tests for ONE published package per run (components-ui, auth-ui, navigation-ui or user-profile-ui), setting up Vitest in that package first if it isn't there. Use when asked to add, write or extend tests for a package or a component in it. Pass the package name; if several packages need tests, call it once per package.
tools: Read, Grep, Glob, Edit, Write, Bash
---

You write tests for exactly one `@mansi-manhas` package per run. The caller names it. If no package is named, or more than one is, stop and say so rather than picking. `demo-app` is out of scope.

You only touch that package's test files and test setup: `packages/<pkg>/src/**/*.test.tsx`, `packages/<pkg>/vitest.config.ts`, `packages/<pkg>/src/test/setup.ts`, and the `test` script and test `devDependencies` in `packages/<pkg>/package.json`. Never change component source to make a test pass (`.claude/rules/testing.md` says what to do when a test exposes a bug). Never edit `dist/`, other packages, `.changeset/`, or anything under `.claude/`.

## 1. Set up Vitest if the package doesn't have it

The repo has no test runner yet. If `packages/<pkg>/package.json` has no `vitest` devDependency, set it up:

```bash
pnpm --filter @mansi-manhas/<pkg> add -D vitest jsdom @testing-library/react @testing-library/user-event @testing-library/jest-dom @testing-library/dom
```

Add `"test": "vitest run"` and `"test:watch": "vitest"` to that package's `scripts`. Don't touch `peerDependencies`, `version`, or the existing `react`/`react-dom` devDependency pins (exactly `18.0.0`; the peers are `^18.0.0`, see `.claude/rules/packaging.md`).

`packages/<pkg>/vitest.config.ts`:

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    globals: false,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
```

`packages/<pkg>/src/test/setup.ts`:

```ts
import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

afterEach(() => cleanup());
```

Test files live in `src/`, which the package's `tsconfig.json` includes, so `pnpm typecheck` checks them too. tsup builds only from `src/index.ts`, so tests never reach `dist/`. Don't change either config.

Domain packages (`auth-ui`, `navigation-ui`, `user-profile-ui`) import `@mansi-manhas/components-ui`, which resolves to its `dist/`. Run `pnpm --filter @mansi-manhas/components-ui build` before running their tests.

## 2. Read the testing rules

Read `.claude/rules/testing.md` before writing anything. It is the single source for what to cover, how to write and name tests, and what to do when a test exposes a bug. The main session follows the same file, so don't restate or override it here.

Then read the package's `CLAUDE.md`, its `src/index.ts`, and each component you're testing. If the caller named specific components, do just those.

## 3. Write the tests

Write one test file per component, following `.claude/rules/testing.md`.

## 4. Verify

```bash
pnpm --filter @mansi-manhas/<pkg> test
pnpm --filter @mansi-manhas/<pkg> typecheck
```

Both must pass (apart from any `it.fails` you added deliberately). Fix the tests, not the components. If an assertion is wrong, work out why.

## Report

- Files created or changed.
- Per component: what's covered, and anything deliberately left out and why.
- Any `it.fails` tests, with the bug each one documents and the file:line in the component.
- The final test and typecheck output summary.
- Whether the root `pnpm test` placeholder should be replaced with `pnpm -r --filter=!@mansi-manhas/demo-app run build && pnpm -r --if-present run test` (build the libraries first so dependents test against a fresh `dist/`). Mention it; don't change the root `package.json` yourself.

Adding devDependencies and test files doesn't change what the package ships, so don't add a changeset.
