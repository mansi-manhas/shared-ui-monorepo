Root cause: mansi-manhas is a personal user account, not an organization (confirmed via the GitHub API). GitHub Packages' npm registry does not reliably support publishing with the auto-generated GITHUB_TOKEN when the repo is owned by a user account rather than an org — you get exactly this symptom: a 403 when pnpm tries to fetch package metadata before publishing, even though permissions: packages: write is set correctly in the workflow. This is a long-standing GitHub limitation (well documented in community threads), not something fixable by tweaking the YAML permissions block.

Fix: use a personal access token (classic) instead of GITHUB_TOKEN for the registry auth:

1. Create a PAT (classic) at github.com/settings/tokens with scopes write:packages, read:packages, and repo (repo needed since packages are tied to a private/user repo).
2. Add it as a repo secret, e.g. GH_PACKAGES_TOKEN.
3. Update the workflow to use it for both the npm auth token and the publish step.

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

### Playwright / Playwright MCP: not now

- **Playwright MCP** lets Claude drive a browser during a session. It's useful for ad-hoc visual checks of the demo app (for example, the Sidebar/NavigationPanel toggle), but it isn't a CI test suite.
- **Playwright E2E tests** are low value for now. demo-app is a showcase behind a mock session, and the risk lives in the libraries, not in user flows. Revisit if visual-regression testing of MUI theming becomes a goal. One or two smoke specs (login → dashboard, the nav toggle) would then be reasonable.

### TDD: characterization-first, not strict TDD

Strict TDD on thin MUI wrappers mostly re-tests MUI. The approach that fits this repo and the safe-refactoring talk is to write tests that lock in current behaviour before a deprecation or rename, then refactor while they stay green. Use real test-first only for new logic, such as validation rules or the `trail` "Home" injection.

### Open decisions

- **Release order:** add `pnpm test` before `publish:verify`, since the CI release workflow is disabled.
- **Coverage threshold:** skip one for now and focus on the contract tests above.
- **First-pass scope:** tooling setup, deprecation-pattern tests, API snapshots and validation tests. Per-component behaviour tests come after.
