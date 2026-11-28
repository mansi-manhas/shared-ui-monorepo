# Demo: Safe Refactoring — Four Kinds of Breaking Change

Backing demo for the talk "Safe Refactoring: The Cost of Change at Scale."
Four patterns, deliberately different in shape and severity:

1. **A small breaking change (prop rename)** — handled *inside the same
   component*, no new export name ever introduced.
2. **A large breaking change (different functionality)** — genuinely needs a
   new component, so it gets a real, permanent name from day one and is
   rolled out behind a feature flag instead of a big-bang swap.
3. **A whole-component deprecation (the actual DatePicker story)** — the old
   component isn't fixable with a new prop, so the *entire component* is
   marked deprecated, in place, while a permanently-named replacement takes
   over.
4. **A breaking change with no source diff at all** — bumping a
   `peerDependencies` floor (React 17→18, MUI v4→v5, react-router v5→v6) is
   itself a semver-major event, because it changes what the *consumer*
   must already have installed, not what the library does.

The naming rule behind patterns 1-3: never introduce a name you intend to
delete later (`XyzNew`, `XyzV2`). If the change is small enough to fit in the
existing component, keep the name. If it's big enough to need a new
component, give it the name it will have forever. Pattern 4 is the reminder
that this rule doesn't cover everything — some breaking changes live entirely
in `package.json`, and semver has to be followed there too.

---

## Pattern 1 — deprecate a prop, not the component (`Breadcrumbs`)

`Breadcrumbs` (`packages/navigation-ui/src/components/Breadcrumbs.tsx`) is
rendered on every page of `demo-app` (Dashboard, Settings, Profile,
Showcase) — the same way a shared DatePicker would render on every page of 8
different applications.

Current state in the repo:

- `Breadcrumbs` — same component, same import, forever. It now accepts a
  deprecated `items` prop (`{ label, href?, onClick? }[]`, caller repeats
  "Home" every time) **and** a new `trail` prop (`{ title, href?, onClick? }[]`,
  "Home" injected automatically). Passing `items` logs a dev-only console
  warning, once.
- `packages/demo-app/src/pages/DashboardPage.tsx` — migrated to `trail`.
- `SettingsPage` / `ProfilePage` / `ShowcasePage` — still on `items`,
  untouched, still fully working.
- `scripts/find-breadcrumbs-usage.mjs` — audit script listing every call
  site and which prop it uses.
- `.changeset/breadcrumbs-trail-prop.md` — a **minor** bump, because nothing
  broke.

Verified: both props render byte-identical MUI/emotion markup for equivalent
data, and the deprecation warning fires exactly once with a clear migration
message (checked via `react-dom/server` against the real built `dist/`).

### Act 1 — what the naive version of this looks like (live-break, then revert)

The point: prove the compiler is not a safety net here. `demo-app`
type-checks against `navigation-ui`'s **built** `dist/index.d.ts`, not its
source — a source change is invisible to every consumer until the library is
rebuilt.

```bash
# Make the "obviously fine" breaking change directly in Breadcrumbs.tsx:
# rename `items` -> `trail` and `label` -> `title` in place, with no
# backward-compatible prop, and no BreadcrumbsProps dual shape.

pnpm --filter @mansi-manhas/navigation-ui build     # the change becomes real
pnpm --filter @mansi-manhas/demo-app typecheck      # now it breaks, everywhere, at once
```

Verified real output — four call sites fail simultaneously, all in files
owned by whoever owns `demo-app`, not by whoever made the change:

```
src/pages/DashboardPage.tsx(19,20): error TS2322: Type '{ items: (...)[]; }' is not assignable to type 'IntrinsicAttributes & BreadcrumbsProps'.
  Property 'items' does not exist on type 'IntrinsicAttributes & BreadcrumbsProps'.
src/pages/ProfilePage.tsx(25,20): error TS2322: ... Property 'items' does not exist ...
src/pages/SettingsPage.tsx(17,20): error TS2322: ... Property 'items' does not exist ...
src/pages/ShowcasePage.tsx(38,20): error TS2322: ... Property 'items' does not exist ...
```

Talking point: the code change took thirty seconds. Fixing four call sites
across pages you may not own, on someone else's release schedule, is the
actual cost — and it's a coordination cost, not a coding one.

```bash
git checkout -- packages/navigation-ui/src/components/Breadcrumbs.tsx
pnpm --filter @mansi-manhas/navigation-ui build     # restore dist/ to the real state
```

### Act 2 — the safe version, already in the repo

Run the app (`pnpm dev:demo`), open the dev console, navigate between pages:

- Dashboard renders via `trail` — pixel-identical to the rest.
- Settings / Profile / Showcase render via `items` — a console warning fires
  once, naming the replacement prop and the audit script.

Same component the whole time. Nobody changes an import statement.

### Act 3 — the coordination problem doesn't go away, it becomes visible

```bash
node scripts/find-breadcrumbs-usage.mjs
```

```
Breadcrumbs migration audit (`items` prop -> `trail` prop)

Migrated (1):
  [x] packages/demo-app/src/pages/DashboardPage.tsx

Still on deprecated `items` prop (3):
  [ ] packages/demo-app/src/pages/ProfilePage.tsx
  [ ] packages/demo-app/src/pages/SettingsPage.tsx
  [ ] packages/demo-app/src/pages/ShowcasePage.tsx

3 call site(s) across 1 package(s) still need a coordinated PR before the `items` prop can be deleted.
```

In this repo it's one package and three files. At the scale the talk
describes — 8 applications, several teams — this same script is the
difference between "we think most people have migrated" and an actual list
of names and PRs. The script finds the call sites; it does not make other
teams merge them. `items` only gets deleted, and the major version only
ships, once that list is empty.

---

## Pattern 2 — deprecate the functionality, replace the component (`Sidebar` → `NavigationPanel`)

`Sidebar` isn't a per-page component like `Breadcrumbs` — it's mounted once,
in `AppLayout`, and persists across every route in the app. If a shared
DatePicker's *behavior* needed to change (not just a prop name — e.g. adding
range selection, changing its whole interaction model), this is the closer
analogy: you can't express "grouped sections with headers" as a new prop on
a component built around a flat/nested item list. It needs a new component.

The naming decision this time: **don't call it `SidebarNew`.** A disposable
name means whoever adopts it early has to migrate *again* later when it gets
its real name. `NavigationPanel` is the permanent name — there is no planned
future rename.

Current state in the repo:

- `Sidebar` (`packages/navigation-ui/src/components/Sidebar.tsx`) — unchanged. Takes a flat/nested `items: SidebarItem[]` tree with per-node expand/collapse.
- `NavigationPanel` (`packages/navigation-ui/src/components/NavigationPanel.tsx`) — the replacement, for real, forever. Takes `sections: NavigationSection[]` — named groups with headers, no nested tree. This is a genuine information-architecture change: migrating means re-modeling your nav data, not find-and-replacing an import.
- `packages/demo-app/src/layout/AppLayout.tsx` — renders **both**, gated by a live "New grouped navigation (beta)" `Switch` in the header. Flip it and the sidebar visually changes shape immediately; flip it back and you're on the old one instantly — zero redeploy, zero import changes anywhere else.
- `.changeset/navigation-panel.md` — a **minor** bump. `Sidebar` isn't deprecated yet.

### Live demo

1. Run `pnpm dev:demo`, log in, land on the dashboard.
2. Point out the flat `Sidebar`: "Account" is a collapsible child node mixed into a single list.
3. Flip "New grouped navigation (beta)" in the top bar. Same routes, same links, now organized into "Workspace" and "Account" sections with headers, no nesting.
4. Flip it back. Nothing broke, nothing reloaded, no code changed.

Talking point: this is what a feature flag is *for* in this kind of
migration — not a permanent architecture, but a way to prove the new
component is safe with a subset of traffic before anyone commits to it. Only
once that's validated does `Sidebar` get its own deprecation warning (like
`Breadcrumbs`'s `items` prop did) and its own audit script — the same Act 3
pattern, run again, once there's real usage data to justify starting the
clock on removal.

---

## Pattern 3 — deprecate the whole component (`DatePicker` → `CalendarField`)

This is the pattern the talk is actually named for. `Breadcrumbs` could grow
a second prop because the new behavior fit inside the same component shape.
`DatePicker` can't: it's a bare native `<input type="date">` that predates
this package's shared field styling entirely — no error state, no helper
text, not built on the `TextField` foundation every other form control
(`Input`, `Select`) shares. There's no prop you can bolt on to fix that; the
whole component has to be replaced.

Current state in the repo:

- `DatePicker` (`packages/components-ui/src/components/DatePicker.tsx`) —
  unchanged, still works exactly as before. The **entire component** carries
  a `@deprecated` JSDoc tag (visible in editors on import, not just one
  prop) and logs a dev-only console warning, once, the first time it renders.
- `CalendarField` (`packages/components-ui/src/components/CalendarField.tsx`)
  — the replacement, for real, forever, no `V2`/`New` in the name. Same
  props shape as `Input`/`Select` (`label`, `errorMessage`, `helperText`),
  built on `TextField`, so it inherits error/helper/disabled styling for
  free instead of reimplementing it.
- `packages/demo-app/src/pages/ShowcasePage.tsx` — its own "Date picker" tab
  renders both, side by side, under "Date pickers — deprecated component,
  new component".
- `.changeset/datepicker-calendarfield.md` — a **minor** bump. Nothing
  broke; `DatePicker` still works, it's just marked for future removal.

### Live demo

1. Run `pnpm dev:demo`, go to Components → Date picker.
2. Open the dev console first — it's silent.
3. Point at the "Date pickers" section: `DatePicker` renders on the left,
   `CalendarField` on the right. The console warning fires the moment
   `DatePicker` mounts, once, naming the replacement.
4. Hover `DatePicker` in an editor with TS support — the whole component
   shows as struck-through/deprecated, not just a prop.

Talking point: Pattern 1 (`Breadcrumbs`) and Pattern 3 (`DatePicker`) look
similar from the outside — both log a console warning and both keep working
— but the trigger for choosing one over the other is entirely about *shape*.
If the new behavior is expressible as a prop on the existing component,
add the prop and deprecate the prop. If it isn't — different foundation,
different props, different rendering model — deprecate the whole component
and give the replacement its permanent name immediately, exactly like
`NavigationPanel` in Pattern 2. The naming rule is the one constant across
all three patterns: never ship a name you plan to delete later.

---

## Pattern 4 — the breaking change hiding in `package.json`

Patterns 1-3 are all about component *code*: a prop, a component body, an
export name. This pattern is about the thing the talk actually opens with —
React 17→18, MUI v4→v5, react-router v5→v6 — and the point is that **none of
that code has to change for the break to happen.** Every package in this
repo already declares a `peerDependencies` floor:

```json
"peerDependencies": {
  "@mui/material": "^5.0.0",
  "react": "18.0.0",
  "react-dom": "18.0.0",
  "react-router-dom": "^6.0.0"
}
```

If any one of those floors moves up — `react: "18.0.0"` → `"19.0.0"`,
`react-router-dom: "^6.0.0"` → `"^7.0.0"` — that's a semver-**major** change
for this package, even with a zero-line diff anywhere in `src/`. The break
isn't in what the library does; it's in what the library now *requires the
consumer to already have installed*. A consuming app still on React 17 or
react-router v5 fails at `npm install`, before a single line of the app's
code runs.

`scripts/demo-legacy-consumer.mjs` proves this with the real package as it
is committed today — no peer ranges are edited, nothing here is
hypothetical. It packs `@mansi-manhas/navigation-ui` (peer floor: React 18,
react-router v6) and tries installing that exact tarball into two throwaway
fixtures with plain `npm install`, using the public npm registry so
`react`/`react-dom`/`react-router-dom` resolve normally:

- A **legacy consumer** already on React 17.0.2 + react-router-dom 5.3.4 —
  this package's peer floor *before* its last major version.
- The **current consumer** on React 18.0.0 + react-router-dom 6.30.6 —
  today's floor.

Same tarball, same install command, both fixtures deleted when the script
exits — nothing here touches the repo.

### Live demo

```bash
node scripts/demo-legacy-consumer.mjs
```

Verified real output — the legacy consumer fails with a real `ERESOLVE`
before npm even gets to installing anything:

```
npm error code ERESOLVE
npm error ERESOLVE unable to resolve dependency tree
...
npm error Could not resolve dependency:
npm error peer react@"18.0.0" from @mansi-manhas/navigation-ui@3.2.0
...
[FAIL] install rejected above — before any code ran, before any test executed.
```

...while the current consumer installs cleanly:

```
added 89 packages, and audited 90 packages in 2s
[PASS] install succeeded.
```

Talking point: this is the same "coordination cost, not a coding cost"
theme as Pattern 1's Act 3, but one level earlier in the pipeline — it's not
even a compile-time or type error, it's a rejected `npm install`. This is
exactly why a `peerDependencies` floor bump gets a **major** changeset here,
the same as any other breaking change in this repo, even when nobody touched
a single component. Semver doesn't grade on the size of the diff.
