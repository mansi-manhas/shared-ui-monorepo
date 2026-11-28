---
name: deprecate
description: Safely deprecate, rename or replace a prop or component in the published libraries, or raise a peer dependency floor. Use whenever a change would otherwise break consumers (renaming/removing a prop, replacing a component, changing a peer range).
---

# Safe deprecation

The full rationale and the four patterns are in `docs/demo-safe-refactoring.md`. Read the section for the pattern you pick before you start.

## 1. Pick the pattern

- **Only a peer dependency floor changes** → Pattern 4 (go to step 6).
- **New behavior fits as a prop on the existing component** → Pattern 1: add a new prop, deprecate the old one (like Breadcrumbs `items` → `trail`).
- **It doesn't fit, and the old component stays for now** → Pattern 2: a new component with its final name, behind a toggle (like Sidebar → NavigationPanel in `AppLayout`). Don't deprecate the old one yet.
- **It doesn't fit, and the old component is being retired** → Pattern 3: deprecate the whole component and add a replacement (like DatePicker → CalendarField).

Naming rule: never ship a name you plan to delete (`XyzNew`, `XyzV2`). Keep the old name, or give the replacement its permanent name.

## 2. Keep the old API working

- Pattern 1: accept both props. Map the old shape onto the new one internally, so both render identical output.
- Patterns 2 and 3: leave the old component unchanged, and keep it exported from `src/index.ts`.

## 3. Mark it deprecated

- `@deprecated` JSDoc on the prop, type or component. Name the replacement and say it "will be removed in the next major version".
- Put the same tag on the `src/index.ts` re-export:

  ```ts
  /** @deprecated Use `CalendarField` instead. */
  export { DatePicker } from "./components/DatePicker";
  ```

## 4. Warn once, dev only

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

## 5. Show it and track migration

- Add the old and new versions side by side in `packages/demo-app/src/pages/ShowcasePage.tsx`. Don't migrate existing showcase usages of deprecated APIs: they're there on purpose for the talk.
- To track call sites, extend or copy `scripts/find-breadcrumbs-usage.mjs`. Removal (a major) happens only when the audit list is empty.

## 6. Pattern 4: peer floor raise

Raising any `peerDependencies` floor is **major**, even with no source change. Follow `.claude/rules/packaging.md`: same range in every library, update `.syncpackrc`, run `pnpm lint:versions`. `node scripts/demo-legacy-consumer.mjs` shows the effect (needs network access).

## 7. Verify and add the changeset

```bash
pnpm --filter @mansi-manhas/<pkg> build
pnpm typecheck
```

Then add a changeset (see `.claude/rules/changesets.md`):
- Deprecation, old API still works → **minor**. The body names the replacement, says the old API keeps working with a dev-only warning, and says it will be removed in a future major. See `.changeset/datepicker-calendarfield.md`.
- Removal or peer-floor raise → **major**, with migration steps.
