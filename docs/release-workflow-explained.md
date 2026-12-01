# Release workflow explained

`.github/workflows/release.yml.txt` is the CI release pipeline for the four publishable libraries. It is turned off right now: GitHub only runs files in `.github/workflows/` that end in `.yml` or `.yaml`, so the `.txt` suffix keeps it from running. It automates the manual release order from CLAUDE.md: version → build → verify → commit → publish → push.

## What starts it

1. **A push to `main`.** It runs the normal changesets flow, applying whatever bumps the pending `.changeset/*.md` files ask for.
2. **A manual run (`workflow_dispatch`)** from the Actions tab, with two optional inputs:
   - `bump`: `patch`, `minor` or `major`, forced on all four packages. The default is `patch`.
   - `version`: an exact version such as `4.0.0`. If you set it, `bump` is ignored.

## Job settings

- **`concurrency`**: releases on the same branch run one after another. A running release is never cancelled partway, because that could leave packages half-published.
- **`permissions`**: `contents: write` lets it push the version commit and tags. `packages: write` lets it publish to GitHub Packages.

## The steps

| Step | What it does |
|---|---|
| Checkout (`fetch-depth: 0`) | Gets the full history and tags. Changesets needs them to work out versions. |
| Setup pnpm | Reads the pnpm version from `packageManager` in the root `package.json`. |
| Setup Node 22 | Turns on the pnpm cache and writes an `.npmrc` that points the `@mansi-manhas` scope at `npm.pkg.github.com`. |
| `pnpm install --frozen-lockfile` | Stops if the lockfile doesn't match `package.json`. |
| Git identity | Makes the version commit as `github-actions[bot]`. |

After that, one of three paths runs, depending on how the workflow was started:

- **Exact version (manual run with `version` set):** runs `npm pkg set version=X` in each of the four packages, then deletes every pending changeset. That stops them causing an extra bump in the next release. This path skips `changeset version`, so **no CHANGELOG entries are written**, and all four packages end up on the same version.
- **Forced bump (manual run without `version`):** writes a temporary `.changeset/manual-release.md` that asks for the chosen bump on all four packages. Changesets merges it with any real pending changesets and keeps the highest bump for each package. A forced `patch` plus a pending `minor` gives a `minor`.
- **Apply changesets (a push, or the forced-bump path):** `pnpm changeset version` consumes the changesets, bumps versions, writes the CHANGELOGs and updates dependent packages.

```mermaid
flowchart TD
    push(["push to main"]) --> setup
    manual(["workflow_dispatch<br/>bump / version inputs"]) --> setup
    setup["Checkout (fetch-depth 0) → Setup pnpm →<br/>Setup Node 22 → install --frozen-lockfile →<br/>git identity"] --> how{"How was it started?"}

    how -- "manual, version set" --> exact["Set exact version<br/>npm pkg set version=X on all 4<br/>delete pending changesets"]
    how -- "manual, no version" --> forced["Write .changeset/manual-release.md<br/>chosen bump on all 4"]
    how -- "push" --> apply
    forced --> apply["pnpm changeset version<br/>highest bump per package wins<br/>CHANGELOGs written"]

    exact -- "no CHANGELOG entries" --> build
    apply --> build["pnpm build"]
    build -- fail --> stop(["Job stops<br/>nothing published"])
    build --> verify["pnpm run publish:verify"]
    verify -- "workspace:* found" --> stop
    verify --> changed{"Files changed?"}
    changed -- yes --> commit["Commit<br/>chore: version packages"]
    changed -- no --> publish
    commit --> publish["pnpm changeset publish<br/>skips versions already on the registry"]
    publish -- "403 today<br/>(GITHUB_TOKEN on a user account)" --> stop
    publish --> pushback["git push --follow-tags"]
```

Then every path does the same:

1. **Build** (`pnpm build`), then **Verify** (`pnpm run publish:verify`). If either fails, the job stops and nothing is published. The verify step guards against shipping a literal `workspace:*` range.
2. **Commit version bump.** It commits only if something changed. A push with no pending changesets leaves the files unchanged, so there's nothing to commit.
3. **Publish** (`pnpm changeset publish`). It authenticates with `NODE_AUTH_TOKEN`. It only publishes versions that aren't on the registry yet, so already-published versions are skipped.
4. **Push** (`git push --follow-tags`). It pushes the version commit and the `@mansi-manhas/pkg@x.y.z` tags back to `main`.

## Why it's turned off

According to `docs/pending.md`, the Publish step gets a **403** from GitHub Packages. `mansi-manhas` is a personal account, not an organization, and the built-in `GITHUB_TOKEN` doesn't reliably work for publishing npm packages there. The planned fix is a classic personal access token (PAT) with `write:packages`, `read:packages` and `repo` scopes, saved as a secret such as `GH_PACKAGES_TOKEN`. The Publish step's `NODE_AUTH_TOKEN` would then use that secret instead of `GITHUB_TOKEN`.

```mermaid
sequenceDiagram
    participant W as Publish step
    participant R as npm.pkg.github.com
    Note over W,R: Today: NODE_AUTH_TOKEN = GITHUB_TOKEN
    W->>R: fetch package metadata
    R-->>W: 403 (user-owned repo)
    Note over W,R: Planned: NODE_AUTH_TOKEN = secrets.GH_PACKAGES_TOKEN (classic PAT)
    W->>R: fetch package metadata
    R-->>W: 200
    W->>R: publish new versions
    R-->>W: published
```

## Things to know before turning it back on

- **Every push to `main` starts a release run.** If no changesets are pending, the run does nothing useful, but it still builds everything and checks the registry.
- **Risk of an endless loop:** the version commit is pushed with the default `GITHUB_TOKEN`, and GitHub doesn't start new workflow runs from pushes made with that token. That's why the bot's commit doesn't trigger another release. If you pass the new PAT to `actions/checkout` as well, its push *will* start the workflow again. Keep the PAT only on the Publish step, or add a condition that skips commits titled `chore: version packages`.

```mermaid
flowchart LR
    run["Release run"] --> push["git push --follow-tags<br/>chore: version packages"]
    push --> tok{"Which token did<br/>checkout use?"}
    tok -- "GITHUB_TOKEN (today)" --> done(["No new run"])
    tok -- "PAT" --> run
```
- **Version rules aren't enforced:** CLAUDE.md says removals and peer-floor bumps must be major releases, but a manual `patch` run won't stop you. The bump you pick is the bump you get.
- **Branch protection:** if you add protection rules to `main`, the bot's direct push will be rejected.
