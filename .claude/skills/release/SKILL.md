---
name: release
description: Version and publish the @mansi-manhas libraries to GitHub Packages (changeset version, build, verify, commit, publish, push), including a package's first-ever manual publish.
disable-model-invocation: true
---

# Release the published libraries

Publishing is outward-facing and can't be undone. Confirm with the user before running `pnpm changeset publish`, `pnpm publish`, or `git push`.

## Rules

- Publish only with `pnpm changeset publish` or `pnpm publish`. **Never `npm publish`**: only pnpm rewrites `workspace:*` to real versions. npm ships the literal string and every consumer's install fails.
- Packages go to GitHub Packages (`https://npm.pkg.github.com`, set in `.npmrc` and each package's `publishConfig`), not the public npm registry.
- Don't edit `version` fields or `CHANGELOG.md` by hand. `pnpm changeset version` writes them.
- `packages/demo-app` is private and is never published.

## Preconditions

1. On `main` with a clean working tree (`git status`).
2. Pending changesets exist in `.changeset/` (other than `config.json` and `README.md`). If none, stop and tell the user there's nothing to release.
3. Auth: `~/.npmrc` must contain `//npm.pkg.github.com/:_authToken=<PAT>` with `write:packages`, `read:packages` and `repo` scopes. Don't read or print the token. If publishing fails with 401/403, ask the user to check it.
4. Run the `release-check` skill and resolve every failure it reports. It also checks the pending bumps against `.claude/rules/changesets.md` (removals, renames without fallback, and peer-floor raises must be `major`).

## Steps

```bash
pnpm changeset version    # bumps package.json versions, writes CHANGELOG.md, deletes consumed changesets
pnpm build                # dist/ is gitignored, so always rebuild
pnpm run publish:verify   # fails if any packed package.json still has a workspace: range
pnpm lint:versions        # peer ranges consistent
```

If `publish:verify` fails, fix the named dependency, rebuild, and verify again. Don't continue until it passes.

Show the user the version bumps (`git diff --stat` and the new CHANGELOG entries), then commit:

```bash
git add .
git commit -m "Version Packages"
```

Then publish (after confirmation):

- **Normal case:** `pnpm changeset publish`. It publishes only versions not yet on the registry, and creates git tags.
- **A package's first-ever publish:** GitHub Packages returns 404 for an unknown package, and changesets treats that as fatal. Publish that one by hand, then use `pnpm changeset publish` for the rest:

  ```bash
  cd packages/<name> && pnpm publish --no-git-checks && cd ../..
  ```

Finally: `git push --follow-tags`.

## CI release workflow (disabled)

`.github/workflows/release.yml.txt` is disabled by its `.txt` suffix. With `GITHUB_TOKEN` it gets a 403, because `mansi-manhas` is a user account, not an org. The fix is a PAT secret (e.g. `GH_PACKAGES_TOKEN`) used for `NODE_AUTH_TOKEN` in the Publish step only. See `docs/pending.md` and `docs/release-workflow-explained.md` before touching it.
