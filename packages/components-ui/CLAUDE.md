# @mansi-manhas/components-ui

This is the base package of generic primitives. Every domain package (auth-ui, navigation-ui, user-profile-ui) depends on it.

- It has no internal dependencies. Never import from another `@mansi-manhas/*` package here.
- A change here affects every package downstream. A breaking change needs a major changeset for this package. Dependents may also need their own changesets.
- One file per component in `src/components/<Name>.tsx`, re-exported along with its prop types from `src/index.ts`.
- `DatePicker` is deprecated in favor of `CalendarField`. That's Pattern 3 in `.claude/skills/safe-refactor/references/patterns.md`. Keep `DatePicker` working, and keep its `@deprecated` tags and its one-time warning. `DatePicker.tsx` is one of the reference implementations of the warning pattern.
