---
paths:
  - "packages/*/package.json"
  - "packages/*/tsup.config.ts"
  - ".syncpackrc"
---

# Packaging rules

These apply to each package's `package.json` and `tsup.config.ts`, and to the root `.syncpackrc`.

## Peer dependencies

- `react` and `react-dom` are pinned to exactly `18.0.0`, as both `peerDependencies` and `devDependencies`. Don't loosen them to a range.
- Every other peer (`@mui/material`, `@emotion/react`, `@emotion/styled`, `react-router-dom`) uses a `^` range with a major-only floor (`^5.0.0`, `^11.0.0`, `^6.0.0`). `.syncpackrc` enforces `^` for those peers. Run `pnpm lint:versions` after any change.
- `devDependencies` can sit on newer minors (e.g. `@mui/material: ^5.18.0`). The peer floor is what consumers must satisfy, so don't raise it just to match the dev version.
- **Raising a peer floor is a semver-major change, even if no source changes.** It breaks every consumer still on the old version. See Pattern 4 in `.claude/skills/safe-refactor/references/patterns.md` before you touch a peer range. `node scripts/demo-legacy-consumer.mjs` shows the effect on React 17 and React 18 consumers (it needs network access).
- If you add a peer to one library, add it with the same range to every library that uses it, and add it to `.syncpackrc`'s `dependencies` list.

## Internal dependencies

- Domain packages depend on `@mansi-manhas/components-ui` as `"workspace:*"` under `dependencies`. `components-ui` has no `@mansi-manhas/*` dependencies at all.
- Never replace `workspace:*` with a hard-coded version. `pnpm publish` rewrites it at pack time. `pnpm run publish:verify` fails if a `workspace:` range survives packing.

## tsup.config.ts

- Every peer dependency and every `@mansi-manhas/*` internal dependency must be listed in `external`. If one is missing, tsup bundles it into `dist/`, and consumers end up with two copies of React or MUI.
- Keep `entry: ["src/index.ts"]`, `format: ["cjs", "esm"]` and `dts: true`. Consumers (including `demo-app`) type-check against the emitted `.d.ts`.

## package.json fields

- Keep `main` / `module` / `types` / `exports` pointing at `dist/`, and `files: ["dist"]`.
- Keep `publishConfig.registry` set to `https://npm.pkg.github.com` and `access: "restricted"`. These packages go to GitHub Packages, not the public npm registry.
- `packages/demo-app` is `"private": true` and must stay that way.
- Don't edit `version` by hand. `pnpm changeset version` sets it.
