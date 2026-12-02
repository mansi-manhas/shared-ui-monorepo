---
name: release-check
description: Read-only pre-release health check for the @mansi-manhas libraries — peer range consistency (syncpack), no workspace: ranges in packed tarballs, tsup externals vs peers, and pending changesets vs changed packages. Use when asked "are we ready to release?", "check before publishing", "does this PR need a changeset?", or before running /release. Does not version, commit or publish.
---

# Release check

Read-only. Run every check even if an earlier one fails, then report one table. Don't fix anything unless the user asks; for each failure, say what to change.

## Steps

Run from the repo root:

```bash
pnpm build                                                    # publish:verify packs dist/, which is gitignored and may be stale
pnpm lint:versions                                            # 1. syncpack lint: peer ranges consistent (.syncpackrc)
pnpm run publish:verify                                       # 2. no workspace: range survives pnpm pack
node .claude/skills/release-check/scripts/check-externals.mjs # 3. every peer and @mansi-manhas/* dep is external in tsup.config.ts
pnpm changeset status --verbose                               # 4. pending changesets and the bumps they'd produce
```

If `pnpm build` fails, report that and skip check 2 (it would pack stale or missing `dist/`), but still run 1, 3 and 4.

## Interpreting check 4 (changesets)

Plain `changeset status` only fails when packages changed and there are **no pending changesets at all**. It doesn't check that each changed package has one, so while `main` has any pending changeset it passes every branch. On a branch (not `main`), also run:

```bash
pnpm changeset status --since=main   # counts only changesets added on this branch
```

It exits non-zero when packages changed since `main` and the branch adds no changeset. On `main` itself there's no diff, so skip it there; the plain command lists the pending changesets.

If `--since=main` exits non-zero, check what actually changed in each changed package (`git diff --name-only main...HEAD -- packages/<pkg>/`, and `git diff main...HEAD -- packages/<pkg>/package.json` for that file). If the only changes are test files (`*.test.ts(x)`, `src/test/`, `vitest.config.mts`) or `devDependencies`/`scripts` in `package.json`, nothing shipped changed and no changeset is needed (see `.claude/rules/changesets.md`). Report check 4 as PASS with a note naming the package and why. Any change to other source files or to published `package.json` fields (`dependencies`, `peerDependencies`, `exports`, `main`/`module`/`types`, `files`) still needs a changeset, so that stays FAIL.

Also compare by hand:

- Each pending changeset's bump against `.claude/rules/changesets.md`. Flag a `minor`/`patch` that removes or renames an export or prop, or raises a peer floor: those must be `major`.
- `packages/demo-app` must never appear in a changeset (it's private).
- No pending changesets at all → "nothing to release", which is not a failure unless there are unreleased changes in `packages/*/src` (`git log <last version tag>..HEAD -- packages/*/src`).

## Report

| Check | Result | Details |
| --- | --- | --- |
| Build | PASS/FAIL | |
| Peer ranges (syncpack) | PASS/FAIL | offending package + dependency |
| workspace: ranges in tarballs | PASS/FAIL/SKIPPED | |
| tsup externals | PASS/FAIL | missing externals per package |
| Changesets | PASS/FAIL/NONE | pending bumps per package, any wrong bump type |

End with a one-line verdict: ready for `/release`, or what blocks it. Never run `pnpm changeset version`, `pnpm changeset publish`, `pnpm publish`, or `npm publish` from this skill.
