Root cause: mansi-manhas is a personal user account, not an organization (confirmed via the GitHub API). GitHub Packages' npm registry does not reliably support publishing with the auto-generated GITHUB_TOKEN when the repo is owned by a user account rather than an org — you get exactly this symptom: a 403 when pnpm tries to fetch package metadata before publishing, even though permissions: packages: write is set correctly in the workflow. This is a long-standing GitHub limitation (well documented in community threads), not something fixable by tweaking the YAML permissions block.

Fix: use a personal access token (classic) instead of GITHUB_TOKEN for the registry auth:

1. Create a PAT (classic) at github.com/settings/tokens with scopes write:packages, read:packages, and repo (repo needed since packages are tied to a private/user repo).
2. Add it as a repo secret, e.g. GH_PACKAGES_TOKEN.
3. Update the workflow to use it for both the npm auth token and the publish step.

```mermaid
flowchart TD
    A["Release workflow: Publish step"] --> B{"Auth token"}
    B -- "GITHUB_TOKEN<br/>(user-owned repo)" --> C["403 on metadata fetch<br/>nothing published"]
    B -- "GH_PACKAGES_TOKEN<br/>(classic PAT)" --> D["Publish succeeds"]
    E["1. Create PAT<br/>write:packages, read:packages, repo"] --> F["2. Save as repo secret<br/>GH_PACKAGES_TOKEN"]
    F --> G["3. Point NODE_AUTH_TOKEN<br/>at the secret"]
    G --> B
```

Next step - Edit release.yml to swap NODE_AUTH_TOKEN/publish step over to reference that new secret (after creating the PAT and adding the secret in GitHub settings)?
---

## Testing strategy (proposed, not yet implemented)

The root `pnpm test` script is still a placeholder that exits 1. This is the agreed direction before implementation.

### What actually breaks in this repo

1. **Deprecation contracts.** `Breadcrumbs` `items` vs `trail` must render equivalently, and the deprecation warning must fire once and never in production. The same applies to DatePicker → CalendarField and Sidebar → NavigationPanel. `docs/demo-safe-refactoring.md` says these were verified by hand via `react-dom/server`, so they should become automated tests.
2. **Public API changes.** Removing or renaming an export from a package's `src/index.ts` is a silent semver-major break.
3. **Accessibility wiring.** `label`, `errorMessage` and `helperText` must connect through `useId` / `aria-describedby`.
4. **Pure logic**, e.g. `packages/auth-ui/src/utils/validation.ts`.
5. **Packaging.** Already covered by `pnpm run publish:verify` and `pnpm lint:versions`.

### Tooling: Vitest + React Testing Library + jsdom

- **Why Vitest:** it's native to Vite (already used by demo-app), handles ESM and TypeScript with no transform setup, is fast, and includes `expectTypeOf` for type-level tests. Jest adds config cost and no benefit here.
- **Layout:** a `test` script in each package, with the root `pnpm test` running `pnpm -r test`. Tests sit next to source as `*.test.tsx`.

### Test layers, in priority order

1. **Characterization tests for the four deprecation patterns.** Each renders both the old and new API, asserts equivalent output, and asserts `console.warn` fires once. Reset the module-level `hasWarned` flag with `vi.resetModules()` between tests.
2. **API surface snapshot.** Snapshot `Object.keys(await import('../src'))` per package. A removed export fails the test and forces a deliberate major changeset.
3. **Type contract tests.** Use `expectTypeOf` to check that deprecated props are still accepted.
4. **Behaviour and a11y tests.** Querying with `getByRole` / `getByLabelText` also checks the a11y wiring. `vitest-axe` can be added later.
5. **One consumer test against built `dist/`.** This mirrors the "the compiler is not a safety net" point: consumers type-check against `dist/`, not source.

```mermaid
flowchart TD
    subgraph Libs["Each library: src/**/*.test.tsx (Vitest + RTL + jsdom)"]
        L1["1. Deprecation characterization<br/>old vs new API: same output, warn once"]
        L2["2. API surface snapshot<br/>Object.keys of src/index"]
        L3["3. Type contracts<br/>expectTypeOf: deprecated props still accepted"]
        L4["4. Behaviour + a11y<br/>getByRole / getByLabelText"]
    end
    L5["5. Consumer test<br/>against built dist/"]
    Libs --> T["pnpm test → pnpm -r test"]
    L5 --> T
    T --> V["pnpm run publish:verify"]
    V --> P["publish"]
```

### Playwright / Playwright MCP: not now

- **Playwright MCP** lets Claude drive a browser during a session. It's useful for ad-hoc visual checks of the demo app (for example, the Sidebar/NavigationPanel toggle), but it isn't a CI test suite.
- **Playwright E2E tests** are low value for now. demo-app is a showcase behind a mock session, and the risk lives in the libraries, not in user flows. Revisit if visual-regression testing of MUI theming becomes a goal. One or two smoke specs (login → dashboard, the nav toggle) would then be reasonable.

### TDD: characterization-first, not strict TDD

Strict TDD on thin MUI wrappers mostly re-tests MUI. The approach that fits this repo and its safe-refactoring patterns is to write tests that lock in current behaviour before a deprecation or rename, then refactor while they stay green. Use real test-first only for new logic, such as validation rules or the `trail` "Home" injection.

### Open decisions

- **Release order:** add `pnpm test` before `publish:verify`, since the CI release workflow is disabled.
- **Coverage threshold:** skip one for now and focus on the contract tests above.
- **First-pass scope:** tooling setup, deprecation-pattern tests, API snapshots and validation tests. Per-component behaviour tests come after.

---

## Storybook setup (proposed, not yet implemented)

Storybook doesn't replace demo-app. They do different jobs:

- **demo-app** checks the libraries together, the way a real consumer uses them: through `dist/`, with routing, the theme and providers.
- **Storybook** renders each component on its own, in every state (variants, disabled, error, empty, long text). It also serves as living docs for consumers.

```mermaid
flowchart LR
    src["packages/*/src<br/>components + *.stories.tsx"]
    src -- "tsup (src/index.ts only)" --> dist["dist/"]
    dist --> demo["demo-app<br/>real consumer: routing, theme, providers"]
    src -- "imports source, hot reload" --> sb["packages/storybook<br/>theme + router + mock-session decorators"]
    note["*.stories.tsx are not imported by<br/>src/index.ts, so they never reach dist/"] -.- dist
```

### Layout

- A new private workspace package, `packages/storybook` (`"private": true`, never published, the same as demo-app). It's the only place that owns the Storybook devDependencies, so the libraries stay lean.
- Framework: `@storybook/react-vite`, which matches the Vite setup demo-app already uses.
- Stories live next to the components as `src/**/*.stories.tsx` in each library. `packages/storybook/.storybook/main.ts` loads them with globs like `../../*/src/**/*.stories.tsx`.
- Stories import from **source**, not `dist/`, so edits hot-reload without running `tsup --watch`. demo-app stays the check against `dist/`.

### Things to wire up

- **MUI theme decorator** in `.storybook/preview.tsx`: wrap every story in the same `ThemeProvider` + `CssBaseline` that consumers use, plus a light/dark toolbar toggle.
- **Router decorator** for components that use `react-router-dom` (Breadcrumbs, Sidebar/NavigationPanel), e.g. a `MemoryRouter`.
- **Mock session/auth context** for `auth-ui` and `user-profile-ui` stories, reusing the mock data from `packages/demo-app/src/data` if it fits.
- **Keep stories out of the published build.** tsup only bundles `src/index.ts`, so stories never reach `dist/`. Each library's `tsconfig.json` includes all of `src`, though, so `pnpm typecheck` would type-check the stories too. Either add `"exclude": ["src/**/*.stories.tsx"]` there and type-check stories from the storybook package, or add `@storybook/react` types as a devDependency of each library.
- **Root scripts:** `pnpm dev:storybook` (port 6006) and `pnpm build:storybook` (static output, gitignored).
- **Peer ranges:** pin React/MUI in `packages/storybook` to the same versions as demo-app so `pnpm lint:versions` (syncpack) stays green.

### Stories, in priority order

1. **The deprecation pairs, side by side:** Breadcrumbs `items` vs `trail`, DatePicker vs CalendarField, Sidebar vs NavigationPanel. This doubles as a visual aid for the safe-refactoring patterns.
2. **`components-ui` primitives** with `label` / `helperText` / `errorMessage` states. Add `@storybook/addon-a11y` to flag broken `aria-describedby` wiring.
3. **Composite components** from `auth-ui`, `navigation-ui` and `user-profile-ui`.

### Link to the testing strategy

- Storybook's Vitest addon (`@storybook/addon-vitest`) can run stories as tests, so the state matrix from layer 4 of the testing strategy can be written once as stories and reused as tests. Decide after the Vitest setup is in place.
- Visual regression (Chromatic or Playwright screenshots of built stories) is out of scope for now, for the same reason Playwright is deferred above.

### Open decisions

- **Hosting:** keep it local only, or deploy the static build (e.g. GitHub Pages) as docs for consumers. The packages are private, so any hosted Storybook would need access control.
- **Order:** set up Vitest first, then Storybook, so the addon decision can be made with both in place.

---

## Enhancements for eval runs

- Fix the network access: let the sandbox reach registry.npmjs.org (via /sandbox), or pre-warm the pnpm store, so installs stop failing.
- Move the `.env` file out of the project folder to a location in the home directory that Claude can't access (outside the sandbox's readable paths), so secrets aren't exposed to the session.

---

## Stop Claude from spawning subagents automatically (to explore)

Goal: avoid the extra token usage from subagent cold starts. A subagent's file reads don't land in the main context, because only its final report comes back. The cost is total token usage and quota, since it re-reads things the main session has already seen.

Second reason, correctness: a subagent (other than `fork`) gets only its own system prompt, the memory files (`CLAUDE.md`, `.claude/rules/`) and the prompt the parent writes. It doesn't see:

- **The conversation:** user corrections, decisions reached, files already read. Anything the parent's prompt leaves out is lost.
- **Skills already loaded in the main session:** if the main session ran `safe-refactor` or `/release` and then delegates the edit, the subagent doesn't have those instructions. It only gets them if it calls the Skill tool itself, if its agent definition preloads them via `skills:` frontmatter, or if the parent pastes them into the prompt.

So delegated work in this repo can skip the safe-refactor and release procedures even though CLAUDE.md is loaded. (To verify: built-in Explore/Plan agents may skip CLAUDE.md entirely to save tokens.)

Options, from lightest to strictest:

1. **CLAUDE.md instruction (soft).** Add to `~/.claude/CLAUDE.md` (all projects) or the repo `CLAUDE.md`:
   ```markdown
   Don't spawn subagents (Agent tool) unless I explicitly ask. Do searches and multi-step work inline.
   ```
   This is guidance only, not enforcement.
2. **Permission deny rule (hard block, recommended).** In `.claude/settings.json` (this project) or `~/.claude/settings.json` (everywhere):
   ```json
   {
     "permissions": {
       "deny": ["Agent"]
     }
   }
   ```
   To block only some types, scope the rule, e.g. `"Agent(Explore)"` or `"Agent(general-purpose)"`.
3. **PreToolUse hook (hard block with a message).** A hook with matcher `Agent` that exits with code 2 and prints e.g. "Do this inline." It blocks the same way as option 2, but Claude sees the reason and adjusts.

Side effects of a full `Agent` deny:

- Skills that fan out to subagents won't work: `/code-review` at max level and `deep-research`. `/code-review ultra` runs in the cloud, so it may still work.
- The `web-fetch` agent gets blocked too. In some sessions that's Claude's only way to read a web page. To keep it, deny only specific types (`Agent(Explore)`, `Agent(general-purpose)`, `Agent(Plan)`) instead of all of `Agent`.

---

## `"type": "module"` for the published libraries (tried, reverted)

Root and `demo-app` are already `"type": "module"`. The four libraries aren't, so tsup emits CJS as `dist/index.js` and ESM as `dist/index.mjs`.

### What adding it changes

- tsup's output names flip: ESM becomes `dist/index.js` + `index.d.ts`, and CJS becomes `dist/index.cjs` + `index.d.cts`. So `main`/`module`/`exports` must change in the same edit, with nested `import`/`require` conditions, each with its own `types`. A `patch` changeset is enough for that part.
- **Blocker: it breaks the CJS build.** In a `type: module` package, esbuild switches the CJS output to Node-style interop: `__toESM(require(x), 1)` in place of `__toESM(require(x))`. Every default import from a CJS dependency that sets `__esModule` then resolves to the whole module object, not its `default`. That covers `import Button from "@mui/material/Button"` and `import styled from "@emotion/styled"`, about 110 imports across the four packages. `require('@mansi-manhas/components-ui')` throws `import_styled.default.span is not a function`.
- `pnpm test`, `pnpm typecheck`, `publish:verify` and `syncpack` all stayed green, because none of them load the CJS build. The only way to catch it is a smoke test: `node -e "require('@mansi-manhas/components-ui')"` from a package directory.
- Unrelated, and already failing before the change: a native Node ESM `import()` of the built packages fails with `ERR_UNSUPPORTED_DIR_IMPORT` on `@mui/material/Stack` (MUI v5's per-component directory imports). Bundlers (Vite, webpack) aren't affected.

### Options if this is picked up again

1. **ESM-only:** tsup `format: ["esm"]` and no `require` entry in `exports`. Breaks `require`/Jest consumers, so it needs a **major** changeset with migration notes.
2. **Keep both formats with a workaround:** a nested `package.json` marking `src/` as `commonjs` for esbuild, or an esbuild plugin. Fragile across tsup/esbuild upgrades, and it undercuts the point of `type: module`.
3. **Named imports from `@mui/material`:** avoids the interop issue but violates the per-component MUI import rule in `.claude/rules/components.md`.

Whichever option is chosen, add a CJS `require` smoke test (CI or `publish:verify`) so this can't regress silently.
