# Demo: Safe Refactoring — Four Kinds of Breaking Change

This is the demo for the talk "Safe Refactoring: The Cost of Change at Scale."
It shows four patterns:

1. **Small change (rename a prop).** Fix it inside the same component. No new
   component name.
2. **Big change (new behavior).** Build a new component with its final name.
   Roll it out behind a feature flag.
3. **Replace a whole component (the DatePicker story).** The old component
   can't be fixed with a new prop. Mark the whole component deprecated and
   add a replacement with its final name.
4. **Breaking change with no code change.** Raising a `peerDependencies`
   floor (React 17→18, MUI v4→v5, react-router v5→v6) is a major version
   bump. It changes what the consumer must have installed.

**The naming rule (patterns 1–3):** never ship a name you plan to delete
later, like `XyzNew` or `XyzV2`. If the change fits the old component, keep
the old name. If it needs a new component, give it its final name from day
one.

Pattern 4 shows the rule doesn't cover everything. Some breaking changes live
only in `package.json`, and semver applies there too.

### Which pattern do I need?

```mermaid
flowchart TD
    A[I need to make a breaking change] --> B{Does any source code change?}
    B -- No, only a peer dependency floor --> P4[Pattern 4<br/>Major version bump]
    B -- Yes --> C{Does the new behavior fit<br/>as a prop on the old component?}
    C -- Yes --> P1[Pattern 1<br/>Add new prop, deprecate old prop]
    C -- No --> D{Is the old component<br/>being retired now?}
    D -- Not yet, test first --> P2[Pattern 2<br/>New component behind a feature flag]
    D -- Yes --> P3[Pattern 3<br/>Deprecate whole component,<br/>add replacement]
```

---

## Pattern 1 — deprecate a prop, not the component (`Breadcrumbs`)

`Breadcrumbs` (`packages/navigation-ui/src/components/Breadcrumbs.tsx`) is on
every page of `demo-app`: Dashboard, Settings, Profile, Showcase. This is like
a shared DatePicker used on every page of 8 apps.

What's in the repo now:

- `Breadcrumbs` keeps the same name and import. It accepts two props:
  - `items` (deprecated): `{ label, href?, onClick? }[]`. The caller adds
    "Home" every time.
  - `trail` (new): `{ title, href?, onClick? }[]`. "Home" is added for you.
  - Using `items` logs a dev-only console warning, once.
- `packages/demo-app/src/pages/DashboardPage.tsx` uses `trail`.
- `SettingsPage`, `ProfilePage`, `ShowcasePage` still use `items`. They are
  unchanged and still work.
- `scripts/find-breadcrumbs-usage.mjs` lists every call site and which prop
  it uses.
- `.changeset/breadcrumbs-trail-prop.md` is a **minor** bump, because
  nothing broke.

Checked: both props render the exact same MUI/emotion HTML for the same data.
The warning fires exactly once with a clear message. (Tested with
`react-dom/server` against the built `dist/`.)

### The prop's lifecycle

```mermaid
flowchart LR
    A["v3.x minor<br/>add trail<br/>deprecate items"] --> B["Teams migrate<br/>call sites"]
    B --> C{"Audit script:<br/>any items left?"}
    C -- Yes --> B
    C -- "No, list is empty" --> D["v4.0 major<br/>delete items"]
```

### Act 1 — the naive version (break it live, then revert)

Point: the compiler won't save you here. `demo-app` type-checks against
`navigation-ui`'s **built** `dist/index.d.ts`, not its source. Consumers
don't see a source change until the library is rebuilt.

```mermaid
flowchart LR
    S["Breadcrumbs.tsx<br/>(source)"] -- "pnpm build" --> D["dist/index.d.ts"]
    D -- "pnpm typecheck" --> A["demo-app pages"]
    S -. "consumers never<br/>read this directly" .-> A
```

```bash
# Make the "obviously fine" change directly in Breadcrumbs.tsx:
# rename `items` -> `trail` and `label` -> `title`, with no
# backward-compatible prop and no dual BreadcrumbsProps shape.

pnpm --filter @mansi-manhas/navigation-ui build     # now the change is real
pnpm --filter @mansi-manhas/demo-app typecheck      # everything breaks at once
```

Real output. Four call sites fail together, all in files owned by the
`demo-app` owner, not the person who made the change:

```
src/pages/DashboardPage.tsx(19,20): error TS2322: Type '{ items: (...)[]; }' is not assignable to type 'IntrinsicAttributes & BreadcrumbsProps'.
  Property 'items' does not exist on type 'IntrinsicAttributes & BreadcrumbsProps'.
src/pages/ProfilePage.tsx(25,20): error TS2322: ... Property 'items' does not exist ...
src/pages/SettingsPage.tsx(17,20): error TS2322: ... Property 'items' does not exist ...
src/pages/ShowcasePage.tsx(38,20): error TS2322: ... Property 'items' does not exist ...
```

Talking point: the code change took thirty seconds. The real cost is fixing
four call sites in pages you may not own, on someone else's schedule. That's
a coordination cost, not a coding cost.

Revert:

```bash
git checkout -- packages/navigation-ui/src/components/Breadcrumbs.tsx
pnpm --filter @mansi-manhas/navigation-ui build     # put dist/ back
```

### Act 2 — the safe version (already in the repo)

Run `pnpm dev:demo`, open the dev console, and move between pages:

- Dashboard uses `trail`. It looks identical to the other pages.
- Settings, Profile, Showcase use `items`. A warning fires once. It names
  the new prop and the audit script.

```mermaid
flowchart TD
    B["Breadcrumbs<br/>(one component)"]
    D["DashboardPage"] -- "trail" --> B
    S["SettingsPage"] -- "items (deprecated)" --> B
    P["ProfilePage"] -- "items (deprecated)" --> B
    W["ShowcasePage"] -- "items (deprecated)" --> B
    B --> R["Same HTML output"]
    B -. "items used" .-> C["console.warn, once"]
```

Same component the whole time. No import changes.

### Act 3 — the coordination problem is still there, but now you can see it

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

Here it's one package and three files. With 8 apps and several teams, this
script turns "we think most people migrated" into a real list of files and
owners. It finds the call sites. It doesn't make other teams merge their
PRs. `items` is deleted, and the major version ships, only when the list is
empty.

---

## Pattern 2 — new behavior, new component (`Sidebar` → `NavigationPanel`)

`Sidebar` is not per-page like `Breadcrumbs`. It is mounted once, in
`AppLayout`, and stays on screen across every route. It's the closer match
for a DatePicker whose *behavior* must change (for example, adding range
selection). "Grouped sections with headers" can't be a new prop on a
component built around a nested item list. It needs a new component.

**Naming:** don't call it `SidebarNew`. Early adopters of a temporary name
have to migrate again when it gets its real name. `NavigationPanel` is the
final name. No rename is planned.

What's in the repo now:

- `Sidebar` (`packages/navigation-ui/src/components/Sidebar.tsx`):
  unchanged. Takes a nested `items: SidebarItem[]` tree. Each node can
  expand and collapse.
- `NavigationPanel` (`packages/navigation-ui/src/components/NavigationPanel.tsx`):
  the permanent replacement. Takes `sections: NavigationSection[]`, which
  are named groups with headers and no nesting. Migrating means reshaping
  your nav data, not just changing an import.
- `packages/demo-app/src/layout/AppLayout.tsx`: renders **both**, picked by
  a "New grouped navigation (beta)" `Switch` in the header. Flip it and the
  sidebar changes at once. Flip it back and you're on the old one. No
  redeploy, no import changes.
- `.changeset/navigation-panel.md`: a **minor** bump. `Sidebar` is not
  deprecated yet.

```mermaid
flowchart TD
    L["AppLayout"] --> F{"Switch:<br/>New grouped navigation (beta)"}
    F -- Off --> S["Sidebar<br/>items: nested tree"]
    F -- On --> N["NavigationPanel<br/>sections: grouped, flat"]
    S --> R["Same routes, same links"]
    N --> R
```

### Live demo

1. Run `pnpm dev:demo`, log in, go to the dashboard.
2. Show the old `Sidebar`: "Account" is a collapsible child inside one list.
3. Turn on "New grouped navigation (beta)". Same routes and links, now in
   "Workspace" and "Account" sections with headers, no nesting.
4. Turn it off. Nothing broke, nothing reloaded, no code changed.

### The rollout

```mermaid
flowchart LR
    A["Ship NavigationPanel<br/>(minor)"] --> B["Feature flag:<br/>try on some traffic"]
    B --> C{"Safe?"}
    C -- No --> B
    C -- Yes --> D["Deprecate Sidebar<br/>+ warning + audit script"]
    D --> E["Audit list empty"]
    E --> F["Remove Sidebar<br/>(major)"]
```

Talking point: the feature flag is not a permanent design. It's how you
prove the new component is safe with some users before anyone commits to
it. Only after that does `Sidebar` get a deprecation warning and an audit
script — the same Act 3 steps as Pattern 1, run again, once real usage data
justifies starting the removal clock.

---

## Pattern 3 — deprecate the whole component (`DatePicker` → `CalendarField`)

This is the pattern the talk is named for. `Breadcrumbs` could add a second
prop because the new behavior fit the same component. `DatePicker` can't.
It's a bare native `<input type="date">` that is older than the package's
shared field styling. It has no error state and no helper text, and it is
not built on `TextField` like `Input` and `Select`. No new prop fixes that.
The whole component must be replaced.

What's in the repo now:

- `DatePicker` (`packages/components-ui/src/components/DatePicker.tsx`):
  unchanged, still works. The **whole component** has a `@deprecated` JSDoc
  tag (editors show it on import) and logs a dev-only console warning once,
  on first render.
- `CalendarField` (`packages/components-ui/src/components/CalendarField.tsx`):
  the permanent replacement, no `V2`/`New` in the name. Same props as
  `Input`/`Select` (`label`, `errorMessage`, `helperText`). Built on
  `TextField`, so it gets error, helper, and disabled styling for free.
- `packages/demo-app/src/pages/ShowcasePage.tsx`: the "Date picker" tab
  shows both side by side, under "Date pickers — deprecated component, new
  component".
- `.changeset/datepicker-calendarfield.md`: a **minor** bump. Nothing broke.
  `DatePicker` still works; it's just marked for removal.

```mermaid
flowchart TB
    subgraph Old["DatePicker (deprecated)"]
        O1["native input type=date"]
        O2["no error state<br/>no helper text"]
    end
    subgraph New["CalendarField (replacement)"]
        T["MUI TextField"] --> N1["label / errorMessage / helperText"]
    end
    subgraph Family["Same foundation as"]
        I["Input"]
        S["Select"]
    end
    T -.-> I
    T -.-> S
```

### Live demo

1. Run `pnpm dev:demo`, go to Components → Date picker.
2. Open the dev console first. It's empty.
3. Point at the "Date pickers" section: `DatePicker` on the left,
   `CalendarField` on the right. The warning fires once when `DatePicker`
   mounts, and names the replacement.
4. Hover `DatePicker` in an editor with TS support. The whole component
   shows as deprecated (struck through), not just one prop.

### Pattern 1 vs Pattern 3

| | Pattern 1 (`Breadcrumbs`) | Pattern 3 (`DatePicker`) |
|---|---|---|
| What is deprecated | One prop (`items`) | The whole component |
| Name after change | Same name | New, permanent name (`CalendarField`) |
| Consumer changes import? | No | Yes |
| Console warning | Once, when `items` is used | Once, on first render |
| Changeset | Minor | Minor |

Talking point: from the outside they look the same — both warn and both
keep working. The choice depends on *shape*. If the new behavior fits as a
prop on the existing component, add the prop and deprecate the old one. If
it doesn't (different foundation, props, or rendering), deprecate the whole
component and give the replacement its final name right away, like
`NavigationPanel`. The one rule across all three: never ship a name you plan
to delete.

---

## Pattern 4 — the breaking change hiding in `package.json`

Patterns 1–3 are about code: a prop, a component, an export name. This one
is about what the talk opens with — React 17→18, MUI v4→v5, react-router
v5→v6. **None of the library's code has to change for this to break
consumers.** Every package here declares a `peerDependencies` floor:

```json
"peerDependencies": {
  "@mui/material": "^5.0.0",
  "react": "18.0.0",
  "react-dom": "18.0.0",
  "react-router-dom": "^6.0.0"
}
```

Raise any floor — `react: "18.0.0"` → `"19.0.0"`, or `react-router-dom:
"^6.0.0"` → `"^7.0.0"` — and it's a **major** change, even with zero lines
changed in `src/`. The library does the same thing. What changed is what the
consumer must already have installed. An app still on React 17 or
react-router v5 fails at `npm install`, before any of its code runs.

`scripts/demo-legacy-consumer.mjs` shows this with the real, committed
package. No peer ranges are edited. It packs `@mansi-manhas/navigation-ui`
(peer floor: React 18, react-router v6) and installs that tarball into two
temporary fixtures with plain `npm install`, using the public npm registry:

- **Legacy consumer:** React 17.0.2 + react-router-dom 5.3.4. This was the
  peer floor before the last major version.
- **Current consumer:** React 18.0.0 + react-router-dom 6.30.6. Today's
  floor.

Same tarball, same command. Both fixtures are deleted when the script ends.
The repo is not touched.

```mermaid
flowchart LR
    P["navigation-ui tarball<br/>peer: react 18, router 6"] --> L["Legacy app<br/>React 17 + router 5"]
    P --> C["Current app<br/>React 18 + router 6"]
    L --> LF["npm install<br/>ERESOLVE: FAIL"]
    C --> CP["npm install<br/>PASS"]
```

Where each kind of break shows up:

```mermaid
flowchart LR
    I["npm install"] --> T["typecheck / build"] --> R["runtime"]
    I -.- P4["Pattern 4:<br/>peer floor bump"]
    T -.- P1["Pattern 1 Act 1:<br/>prop renamed in place"]
```

### Live demo

```bash
node scripts/demo-legacy-consumer.mjs
```

Real output. The legacy consumer fails with `ERESOLVE` before npm installs
anything:

```
npm error code ERESOLVE
npm error ERESOLVE unable to resolve dependency tree
...
npm error Could not resolve dependency:
npm error peer react@"18.0.0" from @mansi-manhas/navigation-ui@3.2.0
...
[FAIL] install rejected above — before any code ran, before any test executed.
```

The current consumer installs fine:

```
added 89 packages, and audited 90 packages in 2s
[PASS] install succeeded.
```

Talking point: same "coordination cost, not coding cost" idea as Pattern 1's
Act 3, but one step earlier. It's not a type error — it's a rejected
`npm install`. That's why a peer floor bump gets a **major** changeset here,
like any other breaking change, even when no component changed. Semver
doesn't care how small the diff is.
