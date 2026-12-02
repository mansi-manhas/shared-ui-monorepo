---
paths:
  - ".changeset/**"
  - "packages/*/CHANGELOG.md"
---

# Changeset rules

## Writing a changeset

- Create one with `pnpm changeset`, or write `.changeset/<kebab-case-summary>.md` by hand in the same format (front-matter mapping each package name to a bump type, then a markdown body). Use a descriptive filename like `breadcrumbs-trail-prop.md`, not a random one.
- List every published package whose shipped code or published `package.json` fields changed (`dependencies`, `peerDependencies`, `exports`, `main`/`module`/`types`, `files`). Changes that only touch tests, `devDependencies` or scripts don't need a changeset. Domain packages pick up a `components-ui` bump automatically (`updateInternalDependencies: "patch"` in `config.json`). Only list them yourself if their own code changed.

## Choosing the bump

| Change | Bump |
| --- | --- |
| Bug fix, no API change | `patch` |
| New component, new prop, new export | `minor` |
| Deprecating a prop or component (old one still works, warns in dev) | `minor` |
| Removing a prop, component, or export | `major` |
| Renaming a prop or changing its type with no fallback | `major` |
| Raising a peer dependency floor (even with no source change) | `major` |

If you're unsure between minor and major, check whether an existing consumer's code or install would break. If it would, the bump is major.

## Writing the body

The body becomes the CHANGELOG entry consumers read. See `.changeset/breadcrumbs-trail-prop.md` and `.changeset/datepicker-calendarfield.md` for examples.

- Say what changed and what the consumer should do.
- For a deprecation, name the replacement, state that the old API keeps working (dev-only warning), and say it will be removed in a future major.
- For a major, give the migration steps.

## Don't

- Don't edit `version` fields or any `CHANGELOG.md` by hand. `pnpm changeset version` generates them from the changeset files.
- Don't edit `.changeset/config.json` unless you're asked to.
- Don't delete pending changesets. `pnpm changeset version` consumes them.
