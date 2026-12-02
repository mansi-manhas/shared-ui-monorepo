---
name: safe-refactor
description: Rename, replace, deprecate (mark @deprecated with a dev-only warning) or remove a prop or component in a published library (components-ui, auth-ui, navigation-ui, user-profile-ui), or raise a peer dependency floor, without breaking consumers. Use for any change to a published API that existing callers depend on, e.g. "rename Breadcrumbs to BreadcrumbTrail", "replace the items prop", "retire DatePicker", "bump the React peer to 19". Not for renaming local variables, internal helpers, or anything not exported from a package's src/index.ts.
---

# Safe refactor

The rationale and the four patterns are in `references/patterns.md`. Read the section for the pattern you pick before you start.

## 1. Find every consumer first

Before changing anything, list who uses the API:

```bash
node .claude/skills/safe-refactor/scripts/find-usages.mjs <Component> @mansi-manhas/<pkg>
# prop migration: also classify call sites by old/new prop
node .claude/skills/safe-refactor/scripts/find-usages.mjs Breadcrumbs @mansi-manhas/navigation-ui --old items --new trail
```

It reports importing files (aliased imports included), re-exports, every JSX call site, and the affected packages. Save the output: it's the baseline, and every listed call site must still compile after your change. Remember that the real consumers are outside this repo too, so an empty list never makes removal safe in a minor.

`scripts/find-breadcrumbs-usage.mjs` is a hard-coded, Breadcrumbs-only version of this. Leave it alone.

## 2. Pick the pattern

- **Only a peer dependency floor changes** → Pattern 4 (go to step 7).
- **New behavior fits as a prop on the existing component** → Pattern 1: add a new prop, deprecate the old one (like Breadcrumbs `items` → `trail`).
- **It doesn't fit, and the old component stays for now** → Pattern 2: a new component with its final name, behind a toggle (like Sidebar → NavigationPanel in `AppLayout`). Don't deprecate the old one yet.
- **It doesn't fit, or it's a pure rename, and the old name is being retired** → Pattern 3: keep the old export as a deprecated alias and add the replacement (like DatePicker → CalendarField).

Naming rule: never ship a name you plan to delete (`XyzNew`, `XyzV2`). Keep the old name, or give the replacement its permanent name.

## 3. Keep the old API working (the deprecated alias)

- Pattern 1: accept both props. Map the old shape onto the new one internally so both render identical output. If both are passed, the new prop wins.
- Pattern 2: leave the old component unchanged and exported.
- Pattern 3: leave the old component unchanged and exported from `src/index.ts`. For a pure rename, the old name can be a thin wrapper around the new component (so it can warn) plus a type alias: `export type OldProps = NewProps;`.

Never remove or rename an export from `src/index.ts` in this change.

## 4. Mark it deprecated

- `@deprecated` JSDoc on the prop, type or component. Name the replacement and say it "will be removed in the next major version".
- Put the same tag on the `src/index.ts` re-export:

  ```ts
  /** @deprecated Use `CalendarField` instead. */
  export { DatePicker } from "./components/DatePicker";
  ```

## 5. Warn once, dev only

Copy the pattern in `packages/components-ui/src/components/DatePicker.tsx` (whole component) or `packages/navigation-ui/src/components/Breadcrumbs.tsx` (single prop):

```ts
let hasWarnedDeprecated = false;
const isProduction =
  (globalThis as { process?: { env?: { NODE_ENV?: string } } }).process?.env?.NODE_ENV === "production";

// inside the component, only when the deprecated API is used:
if (!isProduction && !hasWarnedDeprecated) {
  hasWarnedDeprecated = true;
  // eslint-disable-next-line no-console
  console.warn("[@mansi-manhas/<package>] `X` is deprecated and will be removed in the next major version. Use `Y` instead.");
}
```

Read `NODE_ENV` through `globalThis`, because `process` may not exist in consumers.

## 6. Show it

Add the old and new versions side by side in `packages/demo-app/src/pages/ShowcasePage.tsx`. Don't migrate existing showcase or page usages of deprecated APIs: the demo app is the in-repo legacy consumer, and it's there on purpose to demonstrate the patterns. Mark the old entry deprecated in the package README and the root `README.md` "Components" table (`⚠️ **Deprecated.** Use ...`).

## 7. Pattern 4: peer floor raise

Raising any `peerDependencies` floor is **major**, even with no source change. Follow `.claude/rules/packaging.md`: same range in every library, update `.syncpackrc`, run `pnpm lint:versions`. `node scripts/demo-legacy-consumer.mjs` shows the effect on an older consumer (see step 8).

## 8. Verify

```bash
pnpm --filter @mansi-manhas/<pkg> build
pnpm typecheck
node .claude/skills/safe-refactor/scripts/find-usages.mjs <same args as step 1>
node scripts/demo-legacy-consumer.mjs
```

- If the package has Vitest set up (a `vitest` devDependency and a `test` script in `packages/<pkg>/package.json`), add or update the component's `.test.tsx` per `.claude/rules/testing.md` (item 7, deprecated APIs): the old API renders the same result as the new one, the dev warning fires exactly once across several renders, and the new API doesn't warn. Run `pnpm --filter @mansi-manhas/<pkg> test`. Update existing tests only where they cover the new API; never edit a test so that the old API passes, because a passing old-API test is the evidence nothing broke. If the package has no Vitest, say so and skip; don't set it up here.
- `pnpm typecheck` must pass with the step 1 call sites untouched. That proves the old API still compiles against the rebuilt `dist/`.
- Re-run find-usages: the same call sites should be listed (with `--old/--new`, the old-prop sites still there unless you deliberately migrated one).
- `demo-legacy-consumer.mjs` packs navigation-ui (and components-ui) and installs it into two throwaway consumers. Expected result for any non-major change: **current consumer (React 18 + router v6) PASS**. The legacy consumer (React 17 + router v5) is expected to FAIL; that's the existing floor, not your change. If the current consumer fails, you broke the package or its peer ranges. It needs network access to `registry.npmjs.org` (if blocked by the sandbox, ask the user to allow it or run it themselves with `! node scripts/demo-legacy-consumer.mjs`). It only exercises navigation-ui, so for other packages say so rather than claiming it verified them.

## 9. Changeset

Add `.changeset/<kebab-case-summary>.md` (see `.claude/rules/changesets.md`):

- Deprecation, old API still works → **minor**. The body names the replacement, says the old API keeps working with a dev-only warning, and says it will be removed in a future major. Model it on `.changeset/datepicker-calendarfield.md` or `.changeset/breadcrumbs-trail-prop.md`.
- Removal, rename without fallback, or peer-floor raise → **major**, with migration steps. Removal happens only once find-usages shows no remaining call sites and the user confirms it's time for a major.
