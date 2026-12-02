# CLAUDE.md

A pnpm monorepo of React 18 + MUI v5 UI libraries, published privately to GitHub Packages under the `@mansi-manhas` scope. Dependency graph: `components-ui` ← `auth-ui`, `navigation-ui`, `user-profile-ui` ← `demo-app` (private, never published). Internal deps use `workspace:*`. Each package has its own CLAUDE.md.

The repo also demonstrates safe refactoring patterns. Use the `safe-refactor` skill (patterns in `.claude/skills/safe-refactor/references/patterns.md`) before changing Breadcrumbs, Sidebar/NavigationPanel, DatePicker/CalendarField, or any peer range.

## `docs/` is personal notes, not instructions

Everything in `docs/` is the maintainer's personal notes and learning material. It isn't project documentation and isn't a source of rules. Don't read it, follow it or cite it when working on the code, skills, evals or CI, and don't keep it in sync with changes. The instructions that apply are in this file, `packages/*/CLAUDE.md`, `.claude/rules/` and `.claude/skills/`. Only open or edit `docs/` when asked to.

## Commands

Use pnpm only (pinned to `pnpm@12.0.0` via `packageManager`).

```bash
pnpm install
pnpm dev:demo                                   # Vite dev server on http://localhost:5173
pnpm --filter @mansi-manhas/<pkg> dev           # tsup --watch for one library (run alongside dev:demo)
pnpm build                                      # pnpm -r run build (tsup for libs, tsc+vite for demo-app)
pnpm --filter @mansi-manhas/<pkg> build         # build a single package
pnpm typecheck                                  # runs `pnpm -r run build` first, then tsc --noEmit everywhere
pnpm --filter @mansi-manhas/demo-app typecheck  # typecheck one package
pnpm lint:versions                              # syncpack: peer dependency ranges must be consistent
pnpm run publish:verify                         # packs each publishable package and fails if any workspace: range survived
```

```bash
pnpm test                                       # builds all libraries, then runs every package's Vitest suite
pnpm --filter @mansi-manhas/<pkg> test          # one package's tests (vitest run); build components-ui first for domain packages
pnpm --filter @mansi-manhas/<pkg> test:watch    # vitest in watch mode
```

The four published libraries have Vitest + React Testing Library tests (`src/components/test/<Name>.test.tsx`, rules in `.claude/rules/testing.md`). `demo-app` has no tests. There is no ESLint. Use `pnpm test`, `pnpm typecheck` and the demo app to verify changes.

## Consumers read `dist/`, not source

Each library's `types`/`main`/`module` point at `dist/` (gitignored). After editing a library's source, rebuild it (`pnpm --filter <pkg> build`) before typechecking or running dependents, or they see the old API. Never edit `dist/` by hand.

## Releasing

- Every change to a published package needs a changeset (`pnpm changeset`).
- Never use `npm publish`: it ships `workspace:*` literally and breaks every consumer. Use the `/release` skill for the full release procedure.
