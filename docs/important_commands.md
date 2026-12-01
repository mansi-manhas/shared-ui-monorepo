# Important commands

The commands you use most in this monorepo, grouped by task. Use **pnpm only**.

---

## The release flow at a glance

```mermaid
flowchart TD
    edit["Edit code in packages/&lt;pkg&gt;/src"] --> check["pnpm typecheck<br/>pnpm dev:demo"]
    check --> cs["pnpm changeset<br/><i>creates .changeset/*.md</i>"]
    cs --> ver["pnpm changeset version<br/><i>bumps package.json, writes CHANGELOG.md,<br/>deletes the changeset files</i>"]
    ver --> build["pnpm build<br/><i>creates dist/</i>"]
    build --> verify{"pnpm run publish:verify<br/>any workspace:* left?"}
    verify -- yes --> fix["Fix the dependency,<br/>build again"] --> verify
    verify -- no --> commit["git commit"]
    commit --> first{"First publish<br/>of this package?"}
    first -- yes --> manual["cd packages/&lt;name&gt;<br/>pnpm publish --no-git-checks"]
    first -- no --> pub["pnpm changeset publish"]
    manual & pub --> push["git push"]
```

The same steps as commands:

```bash
pnpm changeset            # 1. record what changed and the bump type
pnpm changeset version    # 2. bump versions, write CHANGELOG.md
pnpm build                # 3. build (dist/ is not committed)
pnpm run publish:verify   # 4. check no workspace:* dependency is left
git add .
git commit -m "Version Packages"
pnpm changeset publish    # 5. publish the new versions
git push
```

Don't change `version` in `package.json` by hand. `pnpm changeset version` does it.

### Which bump type?

```mermaid
flowchart LR
    q{"What did you change?"} --> fix["Bug fix,<br/>no API change"] --> patch["patch<br/>3.2.0 → 3.2.1"]
    q --> add["New prop / component,<br/>or a deprecation"] --> minor["minor<br/>3.2.0 → 3.3.0"]
    q --> brk["Removed or renamed API,<br/>or raised a peer floor"] --> major["major<br/>3.2.0 → 4.0.0"]
```

---

## Setup

### `pnpm install`
Installs dependencies for every package (root and `packages/*`). It also links the local packages to each other, for example `@mansi-manhas/components-ui`.

**When:** after you clone the repo, after you pull changes to `package.json` or `pnpm-lock.yaml`, or after you add or remove a dependency.

### `~/.npmrc` with your GitHub token (once per machine)
Add this line to `~/.npmrc` in your home folder:

```ini
//npm.pkg.github.com/:_authToken=<PAT>
```

The token (a Personal Access Token) needs the `write:packages` and `read:packages` scopes, plus `repo` if the repo is private.

**When:** once, before your first publish. Never commit this file.

---

## Development

### `pnpm dev:demo`
Starts the demo app with Vite at `http://localhost:5173`, with hot reload.

**When:** to see the libraries running in a real app.

### `pnpm --filter <package-name> dev`
Runs `tsup --watch` for one library. It rebuilds that library's `dist/` every time you save.

**When:** while you edit a library. Run it in a second terminal next to `pnpm dev:demo`, so the demo app picks up your changes.

```mermaid
flowchart LR
    save["You save a file in<br/>navigation-ui/src"] --> watch["tsup --watch<br/>rebuilds dist/"] --> vite["Vite dev server<br/>reloads the demo app"]
```

---

## Build and type check

Other packages read a library's built `dist/` folder, not its source. So you must build before you type check.

```mermaid
flowchart LR
    cu["components-ui<br/>dist/"] --> au["auth-ui<br/>dist/"]
    cu --> nu["navigation-ui<br/>dist/"]
    cu --> up["user-profile-ui<br/>dist/"]
    au --> demo["demo-app<br/>tsc --noEmit + vite build"]
    nu --> demo
    up --> demo
    cu --> demo
```

`pnpm -r run build` follows this order, so a library is always built before anything that imports it. `pnpm typecheck` runs that build first, then `tsc --noEmit` everywhere.

### `pnpm build`
Runs `build` in every package (`pnpm -r run build`). Libraries build with tsup into `dist/`. The demo app runs `tsc --noEmit && vite build`.

**When:** before you publish, or to check that everything compiles before a PR.

### `pnpm --filter <package-name> build`
Builds one package only.

**When:** you changed one library and want a faster build.

### `pnpm typecheck`
Builds every package, then runs `tsc --noEmit` in every package.

**When:** before you commit or push.

---

## Dependency checks

### `pnpm lint:versions`
Runs `syncpack lint`. It checks that dependency versions match across all `package.json` files. For example, every package must use the same React version.

**When:** before a release, or after you change a dependency.

### `pnpm add -Dw <package>`
Adds a dev dependency to the **root** `package.json` (`-w` means workspace root).

**When:** for tools the whole repo uses, like `@changesets/cli` or `syncpack`.

### `pnpm run publish:verify`
Packs each publishable package the same way a real publish does. Then it checks each package's `package.json` for any dependency still set to `workspace:`. If it finds one, it fails and names the package and dependency.

**Why it matters:** if a package is published with `"workspace:*"`, it installs fine here but fails for every other app, with only `exit code 1` and no clear message.

**When:** before every publish, including a manual first publish.

---

## Versioning with Changesets

### `pnpm changeset`
Asks you which packages changed, the bump type (`patch`, `minor` or `major`) and a short summary. It creates a file in `.changeset/`.

**When:** for every change to a library that should be released. Add it in the same PR as the code change.

### `pnpm changeset version`
Reads all files in `.changeset/`. It bumps the versions in each `package.json`, updates each `CHANGELOG.md`, and deletes the changeset files.

**When:** when you are ready to release, on `main`.

### `pnpm changeset publish`
Publishes every package whose current version is not on the registry yet. It also creates git tags.

**When:** after `pnpm changeset version` and `pnpm build`. This is the normal way to publish, except for a package's first release.

### First publish of a new package

GitHub Packages returns 404 for a package it has never seen. `pnpm changeset publish` treats that as an error and stops. So publish the first version by hand:

```bash
pnpm run publish:verify
cd packages/<name> && pnpm publish --no-git-checks && cd ../..
```

After that, `pnpm changeset publish` works for all later versions.

### Why pnpm and never npm for publishing

```mermaid
flowchart LR
    src["package.json<br/>components-ui: workspace:*"] --> p["pnpm publish"] --> ok["Published:<br/>components-ui: 3.2.0 ✅"]
    src --> n["npm publish"] --> bad["Published:<br/>components-ui: workspace:* ❌<br/>installs fail for everyone"]
```

Only pnpm replaces `workspace:*` with the real version. npm doesn't understand `workspace:` and publishes it as-is, with no warning.

### `pnpm -r publish --access restricted`
Publishes every publishable package directly, without Changesets. It skips versions that are already published.

**When:** rarely. Only for a custom release that doesn't use Changesets.

---

## Releasing from GitHub Actions (currently turned off)

The workflow is saved as `.github/workflows/release.yml.txt`, so it does not run. It fails with a 403 because `GITHUB_TOKEN` can't publish packages for a user-owned repo. The fix is to use a PAT stored as a repo secret. See [`pending.md`](pending.md).

When it is turned back on, there are two ways to release:

```mermaid
flowchart TD
    a["Option A<br/>push to main"] --> v1["Workflow applies the bump types<br/>from .changeset/*.md"]
    b["Option B<br/>Actions → Release → Run workflow"] --> v2["Workflow forces one bump type<br/>or an exact version on all packages"]
    v1 & v2 --> steps["install → version → build →<br/>verify → commit → publish"]
    steps --> stop["If build or verify fails,<br/>nothing is published"]
```

### Option A: push to main (normal)

1. Run `pnpm changeset`, pick the packages and the bump type (for example `major`), and write a summary.
2. Commit the `.changeset/*.md` file with your code.
3. Push to `main`, or merge your PR into `main`.

The workflow runs `pnpm changeset version`, then builds, verifies and publishes.

### Option B: run the workflow by hand

Use this if you have no changeset file, or you want an exact version number such as `4.0.0`.

1. Push or merge your code to `main`.
2. On GitHub, open **Actions → Release → Run workflow**.
3. Pick the `main` branch.
4. Set `bump` (`patch`, `minor` or `major`), **or** set `version` to an exact number. `version` wins if you set both.
5. Click **Run workflow**.

What happens to pending files in `.changeset/`:

- With `bump`: the workflow adds the bump for all four libraries and still applies the pending files. Each package gets the highest bump asked for.
- With `version`: the workflow sets that exact version on all four libraries and deletes the pending files.
