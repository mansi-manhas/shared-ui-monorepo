---
paths:
  - "packages/*/src/components/**"
---

# Component rules

These apply to every component file in the published libraries (`components-ui`, `auth-ui`, `navigation-ui`, `user-profile-ui`). `packages/demo-app` has no `src/components/` directory, so it's out of scope.

## Exports

- Named exports only. Never use `export default`. Write `export const X = React.forwardRef(...)` or `export function X(...)`.
- Export the props interface as `XProps` from the same file, plus any public supporting types (e.g. `BreadcrumbTrailItem`, `ButtonVariant`).
- Re-export the component and its types explicitly from the package's `src/index.ts`. Never use `export *`. A component isn't public until it's listed there.
- One component per file, named `src/components/<Name>.tsx`. Small private helpers (e.g. a row renderer) can stay in the same file without being exported.
- Use `React.forwardRef` when the component renders a single focusable or DOM-measurable element (inputs, buttons). Always set `X.displayName = "X"` on forwardRef components.

## Prop naming

Reuse the names that already exist in the repo before you invent new ones:

| Purpose | Name | Type |
| --- | --- | --- |
| Field label | `label` | `string` (or `React.ReactNode` if the wrapped MUI prop accepts it) |
| Validation error | `errorMessage` | `string`. Presence means invalid. Don't add a separate `error` boolean. |
| Hint text | `helperText` | `React.ReactNode`. Hidden while `errorMessage` is set. |
| Form-level success | `successMessage` | `string` |
| In-flight state | `loading` | `boolean`, default `false` |
| Disabled | `disabled` | `boolean` |
| Heading / dialog title | `title` | `React.ReactNode` |
| Slot for buttons | `actions` | `React.ReactNode` |
| Visual style | `variant` | string-literal union type named `XVariant` |
| Size | `size` | `"sm" \| "md" \| "lg"`, mapped internally to MUI sizes |
| Collection | `items` | array of an exported `XItem` type |

- Boolean props are bare adjectives or states (`loading`, `collapsed`, `disabled`, `open`). Don't use `is`/`has` prefixes. Use `show*` only for toggling an optional piece of UI (`showCloseButton`).
- Callbacks start with `on`: `onChange`, `onClose`, `onSubmit`, `onDismiss`, `onToggleCollapsed`. Name per-field change callbacks `on<Thing>Change` (e.g. `onNotificationsChange`). Pass values rather than raw DOM events where the component owns the input, like `onChange?: (value: string) => void`.
- When you wrap an MUI component, extend its props with `Omit<MuiXProps, ...>` so you don't leak MUI props you've replaced (e.g. `variant`, `error`, `color`). Spread `...rest` onto the MUI root.
- Document every non-obvious prop with a one-line JSDoc comment, and say what the default is when there is one.
- Don't rename an existing prop in place. Add the new prop, keep the old one working, and deprecate it (see below).

## Accessibility

- Generate IDs with `React.useId()`, and let a consumer-supplied `id` win: `const inputId = id ?? generatedId`.
- Form fields: wire helper/error text via `aria-describedby` pointing at `${inputId}-helper`. Only set it when there is text to point at (`errorMessage || helperText ? helperId : undefined`). Let `errorMessage` set MUI's `error` state.
- Icon-only buttons always get an `aria-label` that describes the action ("Close dialog", "Dismiss alert"). For toggles, the label reflects the next action ("Expand sidebar" / "Collapse sidebar"), and the button also sets `aria-expanded` or `aria-pressed`.
- Landmarks and lists get a name: `<nav aria-label="...">`, breadcrumbs `aria-label="Breadcrumb"`, tabs accept an `"aria-label"` prop with a sensible default.
- Mark the current item with `aria-current="page"`.
- Busy states: set `aria-busy` on the form or button while `loading`. Use `aria-busy={loading || undefined}` so the attribute is omitted when false.
- Dialogs: link the title with `aria-labelledby` using a `useId()` ID.
- Menus/popovers: trigger gets `aria-haspopup` and `aria-expanded`.
- Decorative glyphs (▸, ▾, icons next to text) get `aria-hidden`.
- Never remove focus outlines and never use a click handler on a non-interactive element. Use a `button` (or MUI `Link component="button"`) instead.

## Deprecation

- Never rename or remove a prop or component in place, and never ship `XyzNew` / `XyzV2` names. Use the `safe-refactor` skill for the full procedure (JSDoc tags, warn-once guard, changeset, showcase).

## Imports and dependencies

- Import MUI per component (`import TextField from "@mui/material/TextField"`), not from the `@mui/material` barrel.
- In domain packages, import primitives from `@mansi-manhas/components-ui`, never via a relative path into another package. `components-ui` must not import any `@mansi-manhas/*` package.
- A new runtime import that is a peer or internal package must also be added to `external` in that package's `tsup.config.ts`.

## After editing

- If the package has Vitest set up, add or update the component's `<Name>.test.tsx` per `.claude/rules/testing.md`. If it doesn't, don't set it up as part of this change.
- Add a changeset: **minor** for new or deprecated props and components, **major** for removals or renamed props without a fallback.
