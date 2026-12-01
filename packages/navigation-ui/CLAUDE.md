# @mansi-manhas/navigation-ui

Navigation components: `Navbar`, `Sidebar`, `NavigationPanel`, `Breadcrumbs`, `Tabs`, `DropdownMenu` and `UserMenu`. Shared item types live in `src/types.ts`.

Two of the safe-refactoring patterns live here. Use the `safe-refactor` skill (patterns in `.claude/skills/safe-refactor/references/patterns.md`) before you touch either one:
- **Breadcrumbs `items` → `trail`**: `items` is deprecated but still has to work. `Breadcrumbs.tsx` is a reference implementation of the deprecation-warning pattern. `node scripts/find-breadcrumbs-usage.mjs` (from the repo root) lists call sites that still use `items`.
- **Sidebar → NavigationPanel**: `NavigationPanel` is the replacement under its permanent name. `Sidebar` stays exported, and the demo app can toggle between the two live.

`react-router-dom` is a peer dependency and is external in `tsup.config.ts`. `node scripts/demo-legacy-consumer.mjs` installs this package into React 17 and React 18 fixtures to show what happens with the peer range. It needs network access.
