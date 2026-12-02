---
name: new-component
description: Add a brand-new component to a published library (components-ui, auth-ui, navigation-ui, user-profile-ui) — component file, index.ts export, tsup externals, demo showcase section, README rows and a minor changeset. Use for "add an X component to <pkg>". Not for changing, fixing or restyling an existing component, and not for replacing one (use safe-refactor).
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

## 6. Document it

Add a row to both component tables, in the same style as the existing rows:

- `packages/<pkg>/README.md` → "Available components" table (`| \`Name\` | key props and behavior |`).
- Root `README.md` → "Components" section, the `### \`@mansi-manhas/<pkg>\`` table (`| \`Name\` | one-line purpose, exported types in parentheses |`).

If the new component replaces an existing one, stop: that's a deprecation, so use the `safe-refactor` skill instead.

## 7. Test and verify

If the package has Vitest set up (a `vitest` devDependency and a `test` script in `packages/<pkg>/package.json`), add `packages/<pkg>/src/components/test/<Name>.test.tsx` following `.claude/rules/testing.md`, and run `pnpm --filter @mansi-manhas/<pkg> test`. If it doesn't, don't set Vitest up here: say the package has no tests yet and that the `test-writer` subagent can add them.

```bash
pnpm --filter @mansi-manhas/<pkg> build
pnpm typecheck
```

Optionally run `pnpm dev:demo` and check the showcase at http://localhost:5173.

## 8. Changeset

Write `.changeset/<kebab-case-summary>.md` with a **minor** bump for `<pkg>`. Don't list demo-app, which is private. Body: one or two sentences saying what the component is and its main props, since it becomes the CHANGELOG entry.
