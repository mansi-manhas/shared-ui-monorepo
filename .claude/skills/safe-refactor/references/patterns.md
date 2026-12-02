# Safe-refactoring patterns

Four ways to make a breaking change without breaking consumers. Each pattern has a working example in this repo. Read only the section for the pattern you picked in SKILL.md step 2.

**Naming rule (patterns 1–3):** never ship a name you plan to delete (`XyzNew`, `XyzV2`). If the change fits the old component, keep the old name. If it needs a new component, give it its final name from the start.

**Why the compiler won't warn you:** consumers (including `demo-app`) typecheck against each library's built `dist/index.d.ts`, not its source. A breaking edit to a component looks fine until the library is rebuilt, and then every call site fails at once, usually in files the person making the change doesn't own. Always rebuild before `pnpm typecheck`.

## Choosing a pattern

```
Does any source code change?
├─ No, only a peerDependencies floor ............. Pattern 4 (major)
└─ Yes: does the new behaviour fit as a prop on the existing component?
   ├─ Yes ........................................ Pattern 1 (minor)
   └─ No: is the old component being retired now?
      ├─ Not yet, test the new one first ......... Pattern 2 (minor)
      └─ Yes ..................................... Pattern 3 (minor)
```

| | Pattern 1 | Pattern 2 | Pattern 3 | Pattern 4 |
|---|---|---|---|---|
| Example | `Breadcrumbs` `items` → `trail` | `Sidebar` → `NavigationPanel` | `DatePicker` → `CalendarField` | React / router peer floor |
| What's deprecated | One prop | Nothing yet | The whole component | n/a |
| Consumer changes import? | No | Yes, when they opt in | Yes | No, they upgrade the peer |
| Warning | Once, when the old prop is used | None | Once, on first render | n/a |
| Changeset | minor | minor | minor | **major** |

## Pattern 1: deprecate a prop, not the component

Example: `packages/navigation-ui/src/components/Breadcrumbs.tsx`.

- Same component name and import. It accepts both props:
  - `items` (deprecated): `{ label, href?, onClick? }[]`; the caller adds "Home".
  - `trail` (new): `{ title, href?, onClick? }[]`; "Home" is added automatically.
- Both props must render identical HTML for the same data. If both are passed, the new prop wins.
- Using the old prop logs a dev-only `console.warn` once, naming the new prop.
- Existing call sites stay as they are. In this repo `DashboardPage` uses `trail`; `SettingsPage`, `ProfilePage` and `ShowcasePage` deliberately keep `items` as legacy consumers.
- Changeset: minor (`.changeset/breadcrumbs-trail-prop.md`).

Lifecycle: minor adds the new prop and deprecates the old one → teams migrate → `find-usages.mjs` re-run until no old-prop call sites remain → only then a major removes the old prop. Consumers outside this repo exist too, so an empty in-repo list alone doesn't justify removal in a minor.

## Pattern 2: new behaviour, new component, behind a toggle

Example: `Sidebar` → `NavigationPanel` in `packages/navigation-ui/src/components/`.

Use when the new behaviour can't be a prop. `NavigationPanel` takes `sections: NavigationSection[]` (flat groups with headers). `Sidebar` takes a nested `items: SidebarItem[]` tree. Migrating means reshaping data, not just changing an import.

- The old component stays unchanged, exported and **not** deprecated yet.
- The new component gets its permanent name.
- A consumer can switch between them without redeploying: `packages/demo-app/src/layout/AppLayout.tsx` renders both behind a "New grouped navigation (beta)" `Switch`.
- Changeset: minor (`.changeset/navigation-panel.md`).

Lifecycle: ship the new component (minor) → try it behind the toggle → once it's proven, deprecate the old one using the Pattern 3 steps (warning, `@deprecated`, usage audit) → remove it in a major when no call sites remain.

## Pattern 3: deprecate the whole component, add a replacement

Example: `packages/components-ui/src/components/DatePicker.tsx` → `CalendarField.tsx`.

Use when no new prop can fix the component. `DatePicker` is a bare native `<input type="date">` with no error state or helper text and isn't built on `TextField`. `CalendarField` is built on `TextField` and shares `Input`/`Select`'s props (`label`, `errorMessage`, `helperText`).

- The old component stays working and exported from `src/index.ts`, with `@deprecated` JSDoc on the component **and** on its `src/index.ts` re-export (editors strike through the import).
- It logs a dev-only `console.warn` once, on first render, naming the replacement.
- The replacement gets its permanent name.
- For a pure rename, the old name can be a thin wrapper around the new component (so it can warn) plus `export type OldProps = NewProps;`.
- Show both side by side in `packages/demo-app/src/pages/ShowcasePage.tsx`.
- Changeset: minor (`.changeset/datepicker-calendarfield.md`).

## Pattern 4: the breaking change in `package.json`

Raising any `peerDependencies` floor is a **major** change, even with zero lines changed in `src/`. The library behaves the same. What changes is what the consumer must already have installed: an app on the old peer fails at `npm install` (`ERESOLVE`) before any of its code runs.

Current floors in every library:

```json
"peerDependencies": {
  "@mui/material": "^5.0.0",
  "react": "^18.0.0",
  "react-dom": "^18.0.0",
  "react-router-dom": "^6.0.0"
}
```

- Follow `.claude/rules/packaging.md`: the same range in every library that uses the peer, update `.syncpackrc`, run `pnpm lint:versions`.
- Changeset: major, with migration steps (which peer versions consumers must move to).
- `node scripts/demo-legacy-consumer.mjs` shows the effect. It packs `@mansi-manhas/navigation-ui` (and `components-ui`) and installs the tarball into two throwaway consumers with plain `npm install` from the public registry:
  - legacy (React 17.0.2 + react-router-dom 5.3.4): expected **FAIL**, which is the existing floor;
  - current (React 18.0.0 + react-router-dom 6.x): expected **PASS**.

  If the current consumer fails, the change broke the package or its peer ranges. The script only covers navigation-ui and needs network access to `registry.npmjs.org`. It doesn't touch the repo.
