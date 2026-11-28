---
name: new-component
description: Add a new component to one of the published libraries (components-ui, auth-ui, navigation-ui, user-profile-ui), wired into exports, the build, the demo showcase and a changeset.
---

# Add a new component

## 1. Choose the package

- Generic primitive (no domain knowledge) → `packages/components-ui`.
- Domain component → the matching domain package. Build it from `@mansi-manhas/components-ui` primitives. If a primitive is missing, add it to components-ui first (run this skill for it), then rebuild components-ui.

Read that package's `CLAUDE.md` first.

## 2. Write the component

Create `packages/<pkg>/src/components/<Name>.tsx`, one component per file. Follow `.claude/rules/components.md` (it loads when you touch the file): named exports, `<Name>Props` exported from the same file, prop names from its table, a11y rules, per-component MUI imports. If it wraps an MUI component, look at an existing wrapper such as `packages/components-ui/src/components/CalendarField.tsx` or `Input.tsx`.

Pick a permanent name. No `New` / `V2` suffixes.

## 3. Make it public

Add explicit re-exports to `packages/<pkg>/src/index.ts`. Never use `export *`:

```ts
export { Name } from "./components/Name";
export type { NameProps } from "./components/Name";
```

## 4. Check the build config

If the component imports a peer or internal package that isn't already in `external` in `packages/<pkg>/tsup.config.ts`, add it there, and to `peerDependencies` per `.claude/rules/packaging.md`. Then run `pnpm lint:versions`.

## 5. Show it in the demo

Add a `<Section>` to `packages/demo-app/src/pages/ShowcasePage.tsx` that renders the component in its main states (e.g. default, error, disabled, loading).

## 6. Verify

```bash
pnpm --filter @mansi-manhas/<pkg> build
pnpm typecheck
```

Optionally run `pnpm dev:demo` and check the showcase at http://localhost:5173.

## 7. Changeset

Write `.changeset/<kebab-case-summary>.md` with a **minor** bump for `<pkg>`. Don't list demo-app, which is private.
