---
paths:
  - "packages/*/src/**/*.test.ts"
  - "packages/*/src/**/*.test.tsx"
  - "packages/*/src/test/**"
  - "packages/*/vitest.config.mts"
---

# Testing rules

These apply to Vitest + React Testing Library tests in the published libraries (`components-ui`, `auth-ui`, `navigation-ui`, `user-profile-ui`). Both the main session and the `test-writer` subagent follow them.

## Does the package have tests?

A package has tests set up only when its `package.json` has a `vitest` devDependency and a `test` script. If it doesn't, don't set Vitest up inline as a side effect of another change. Mention that the `test-writer` subagent can set it up, and carry on without tests.

## What to test

Test only exported components, through their public props, the way a consumer uses them. For each component cover, in this order:

1. **Renders** with minimal required props, found by role and accessible name.
2. **Props that change output**: `variant`, `size`, `loading`, `disabled`, `errorMessage` vs `helperText`, `items`, `title`/`actions` slots.
3. **Callbacks**: each `on*` prop fires with the documented value (not a DOM event where the component owns the input) and doesn't fire when `disabled` or `loading`.
4. **Accessibility contract** from `.claude/rules/components.md`: `aria-describedby` points at the helper text and is absent when there's none; consumer `id` wins over the generated one; `aria-busy` present only while loading; icon buttons have an `aria-label`; toggles set `aria-expanded`/`aria-pressed`; `aria-current="page"` on the current item; dialogs are named by their title.
5. **Keyboard**: anything clickable works with `userEvent.keyboard("{Enter}")` / `" "` and is reachable with `userEvent.tab()`; Escape closes dialogs and menus.
6. **forwardRef**: the ref reaches the DOM element, and `displayName` is set.
7. **Deprecated APIs** (see `.claude/skills/safe-refactor/references/patterns.md`): the old API still renders the same result as the new one, and the dev warning fires exactly once across multiple renders. Spy with `vi.spyOn(console, "warn").mockImplementation(() => {})`. The warn-once guard is module state, so use `vi.resetModules()` and a dynamic `import()` when a test needs a fresh guard.

Don't snapshot-test MUI output, don't assert on MUI class names or emotion styles, and don't test MUI's own behavior.

## How to write them

- One file per component, in a `test/` folder beside it: `src/components/test/<Name>.test.tsx` (imports the component from `../<Name>`, helpers from `../../test/`).
- Import vitest functions explicitly (`import { describe, it, expect, vi } from "vitest"`); `globals` is off.
- Query by role and accessible name first (`getByRole("button", { name: "Close dialog" })`), then `getByLabelText`, then `getByText`. Use `getByTestId` only as a last resort.
- Use `userEvent.setup()` rather than `fireEvent`.
- Use `findBy*` / `waitFor` for anything async (MUI transitions, menus, dialogs). Don't use fake timers unless the component has its own timers.
- Components that use `react-router-dom` (`Link`, `NavLink`, `useLocation`) need wrapping in `<MemoryRouter initialEntries={["/path"]}>`. Put a small `renderWithRouter` helper in `src/test/` if more than one file needs it.
- Test names state behavior from the user's side ("disables submit while loading"), not implementation.

```tsx
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "../Button";

describe("Button", () => {
  it("calls onClick when activated with the keyboard", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Save</Button>);
    await user.tab();
    await user.keyboard("{Enter}");
    expect(onClick).toHaveBeenCalledOnce();
  });
});
```

## When a test finds a bug

Never change component source just to make a test pass, and never weaken an assertion to get it green. If a test exposes a real bug, keep the test, mark it `it.fails(...)` with a comment explaining the bug, and report it with the component's file:line.

## Running them

```bash
pnpm --filter @mansi-manhas/<pkg> test       # one package, no build
pnpm --filter @mansi-manhas/<pkg> typecheck  # test files live in src/, so tsc checks them too
```

Domain packages (`auth-ui`, `navigation-ui`, `user-profile-ui`) import `@mansi-manhas/components-ui` from its `dist/`. Run `pnpm --filter @mansi-manhas/components-ui build` before testing them, or the tests run against stale code.

Test files and devDependencies don't change what a package ships, so a test-only change needs no changeset.
