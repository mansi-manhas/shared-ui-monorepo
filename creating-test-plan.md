# Plan: Add Vitest + RTL tests to all four published packages

## Context
The repo has no test runner. The root `pnpm test` is a placeholder that exits 1. The goal is tests for `components-ui`, `auth-ui`, `navigation-ui` and `user-profile-ui`, written by four `test-writer` subagents running in parallel worktrees and then merged. Each package gets its own `test` script, and the root `pnpm test` runs all four suites.

## Steps

### 1. Integration branch
- From clean `main` (dc7cd08), create the branch `add-package-tests`. All merges go there. Nothing is pushed.

### 2. Launch four `test-writer` agents in parallel
- Send all four in one message: `subagent_type: "test-writer"`, `isolation: "worktree"`, run in the background, one package each.
- Each prompt says:
  - Which package it owns, and that it touches only that package (this is already the agent's contract).
  - Run `pnpm install` first, because a fresh worktree has no `node_modules`. For domain packages, also run `pnpm --filter @mansi-manhas/components-ui build` so tests import a built `dist/`.
  - Follow `.claude/rules/testing.md`: one `src/components/<Name>.test.tsx` per exported component, plus `vitest.config.ts`, `src/test/setup.ts` and, for router-using packages, a `renderWithRouter` helper. Use `it.fails` for real bugs. Never edit component source.
  - Use the exact same versions of `vitest`, `jsdom` and `@testing-library/*` in every package, so syncpack stays clean and the lockfile merges cleanly. Pin them to the versions that `pnpm add` resolves today, and report them.
  - Commit to its worktree branch when `test` and `typecheck` pass, with the attribution line.
- Scope: components-ui has 14 components, auth-ui 6 components plus `utils/validation.ts` (tested through the forms that use it), navigation-ui 7 (Breadcrumbs, Sidebar and NavigationPanel need MemoryRouter), user-profile-ui 6.

### 3. Merge
- Merge each worktree branch into `add-package-tests` one at a time.
- Each branch changes a different `packages/<pkg>/` tree, so the only expected conflict is `pnpm-lock.yaml`. Resolve it by taking the integration branch's copy, then running `pnpm install` to regenerate it from the merged `package.json` files. Commit.
- If the vitest or RTL versions differ between packages, align them to one version and re-run `pnpm install`.

### 4. Root test script (`/package.json`)
- Replace the placeholder with:
  `"test": "pnpm -r --filter=!@mansi-manhas/demo-app run build && pnpm -r --if-present run test"`
  - Build first, so domain-package tests run against a fresh `components-ui/dist`.
  - `--if-present` skips `demo-app`, which has no test script.
- Per-package scripts stay as the agents add them: `test` (`vitest run`) and `test:watch` (`vitest`). Run them with `pnpm --filter @mansi-manhas/<pkg> test`.
- Update the root `CLAUDE.md` Commands section, which currently says there is "no test runner" and that `pnpm test` is a placeholder, to list the root and per-package test commands. Update each `packages/*/CLAUDE.md` too if it says there are no tests.
- No changeset: the root package is private, and test-only changes don't change what the packages ship (`.claude/rules/testing.md`).

### 5. Cleanup
- Remove the four new agent worktrees once they're merged. Leave the 30 pre-existing stale `.claude/worktrees/agent-*` entries alone and mention them to you.

## Verification (on `add-package-tests`)
1. `pnpm install` with a clean lockfile
2. `pnpm test` at the root: builds all libraries, then runs all four suites green, apart from deliberate `it.fails`
3. `pnpm --filter @mansi-manhas/<pkg> test` for each of the four packages
4. `pnpm typecheck`, which also checks the test files because they live in `src/`
5. `pnpm lint:versions`
6. `pnpm run publish:verify`, to confirm test files and devDependencies don't leak into the tarballs
7. A report to you listing every `it.fails` bug with its file:line
