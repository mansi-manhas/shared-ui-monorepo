# shared-ui-monorepo

A pnpm monorepo of reusable **React 18 + MUI v5** UI libraries. The libraries are published privately to GitHub Packages under the `@mansi-manhas` scope. A Vite **demo app** in the repo consumes all of them.

The repo also backs the talk **"Safe Refactoring: The Cost of Change at Scale."** Several components show, in working code, how to deprecate and replace an API without breaking consumers. See [Safe refactoring patterns](#safe-refactoring-patterns).

---

## Packages

| Package | Version | What it contains |
| --- | --- | --- |
| [`@mansi-manhas/components-ui`](packages/components-ui) | 3.2.0 | Generic, accessible primitives. The base package, with no internal dependencies. |
| [`@mansi-manhas/auth-ui`](packages/auth-ui) | 3.2.0 | Login, signup and password-recovery forms. |
| [`@mansi-manhas/navigation-ui`](packages/navigation-ui) | 3.2.0 | Navbar, sidebar/navigation panel, breadcrumbs, tabs and menus. |
| [`@mansi-manhas/user-profile-ui`](packages/user-profile-ui) | 3.2.0 | Profile cards, headers, forms and account settings. |
| [`@mansi-manhas/demo-app`](packages/demo-app) | private | A Vite + react-router app that uses every library. It is never published. |

---

## Architecture

### Package dependency graph

`components-ui` is the foundation. Each domain package depends on it through `workspace:*` and builds on a few of its primitives. The demo app depends on all four libraries. Everything shares one set of **peer dependencies**, which the consuming app provides.

```mermaid
flowchart TD
    subgraph app["Consumer"]
        demo["demo-app<br/><i>Vite · private</i>"]
    end

    subgraph domain["Domain packages"]
        auth["auth-ui"]
        nav["navigation-ui"]
        profile["user-profile-ui"]
    end

    subgraph base["Base package"]
        comp["components-ui"]
    end

    subgraph peers["Peer dependencies (provided by the consumer)"]
        react["react / react-dom<br/>18.0.0 (exact)"]
        mui["@mui/material ^5<br/>@emotion/react ^11<br/>@emotion/styled ^11"]
        router["react-router-dom ^6"]
    end

    demo --> auth
    demo --> nav
    demo --> profile
    demo --> comp

    auth -- "Button · Input · Alert · Checkbox" --> comp
    profile -- "Avatar · Button · Card · Checkbox · Input" --> comp
    nav -- "Avatar" --> comp

    comp -.-> peers
    auth -.-> peers
    nav -.-> peers
    profile -.-> peers
```

Solid arrows are `workspace:*` dependencies. Dotted arrows are peer dependencies, which are never bundled.

### Build pipeline: source → `dist/` → consumers

Each library builds with **tsup** from a single entry point, `src/index.ts`. Peer dependencies, plus `components-ui` in the domain packages, are marked `external`, so they are never bundled.

```mermaid
flowchart LR
    src["src/index.ts<br/><i>public API</i>"] --> tsup(["tsup"])
    tsup --> cjs["dist/index.js<br/>CJS"]
    tsup --> esm["dist/index.mjs<br/>ESM"]
    tsup --> dts["dist/index.d.ts<br/>types"]
    cjs & esm & dts --> pkg["package.json<br/>main · module · types · exports"]
    pkg --> consumer["Dependent packages<br/>& demo-app"]
```

> **Important:** consumers type-check against the **built** `dist/`, not the source, and `dist/` is gitignored. After editing a library, rebuild it (`pnpm --filter <pkg> build`). Until you do, dependents keep seeing the old API. This is why `pnpm typecheck` builds everything first.

### Demo app structure

```mermaid
flowchart TD
    main["main.tsx<br/>BrowserRouter"] --> session["SessionProvider<br/><i>mock session</i>"]
    session --> routes{"Routes"}

    routes --> login["/login<br/>LoginPage"]
    routes --> forgot["/forgot-password<br/>ForgotPasswordPage"]
    routes --> guard["RequireAuth"]
    routes -. "/ and *" .-> redirect["→ /dashboard"]

    guard --> layout["AppLayout<br/>Navbar + Sidebar ⇄ NavigationPanel toggle"]
    layout --> dash["/dashboard"]
    layout --> prof["/profile"]
    layout --> settings["/settings"]
    layout --> show["/showcase<br/><i>old vs. new components side by side</i>"]
```

`AppLayout` has a live switch, "New grouped navigation (beta)", that flips between the original `Sidebar` and its replacement `NavigationPanel` with no redeploy. `ShowcasePage` renders the deprecated components next to their replacements.

---

## Components

### `@mansi-manhas/components-ui`

| Component | Purpose |
| --- | --- |
| `Button` | Variants and sizes (`ButtonVariant`, `ButtonSize`) |
| `Input` | A `TextField` wrapper with `label` / `errorMessage` / `helperText` |
| `Select` | A select field driven by `SelectOption[]` |
| `CalendarField` | A date field built on `TextField`, with error and helper text |
| `DatePicker` | ⚠️ **Deprecated.** Use `CalendarField` |
| `Checkbox` | A labelled checkbox |
| `Radio` | A radio group driven by `RadioOption[]` |
| `Modal` | A dialog |
| `Card` | A content container |
| `Badge` | A status badge (`BadgeVariant`) |
| `Alert` | An inline alert (`AlertVariant`) |
| `Spinner` | A loading indicator (`SpinnerSize`) |
| `Avatar` | An image or initials avatar (`AvatarSize`) |
| `Tooltip` | A hover or focus tooltip |

### `@mansi-manhas/auth-ui`

| Component | Purpose |
| --- | --- |
| `LoginForm` | Email and password login, typed as `LoginFormData` |
| `SignupForm` | Account registration (`SignupFormData`) |
| `ForgotPasswordForm` | Request a password reset (`ForgotPasswordFormData`) |
| `ResetPasswordForm` | Set a new password (`ResetPasswordFormData`) |
| `PasswordInput` | A password field with a show/hide toggle |
| `SocialLoginButtons` | OAuth provider buttons (`SocialProvider`, `SocialLoginOption`) |

### `@mansi-manhas/navigation-ui`

| Component | Purpose |
| --- | --- |
| `Navbar` | Top application bar |
| `NavigationPanel` | Side navigation grouped into titled `NavigationSection`s. The permanent replacement for `Sidebar` |
| `Sidebar` | Side navigation driven by a nested `SidebarItem` tree. Being replaced by `NavigationPanel` |
| `Breadcrumbs` | Breadcrumb trail. Use the `trail` prop; `items` is ⚠️ **deprecated** |
| `Tabs` | Tab bar (`TabItem[]`) |
| `DropdownMenu` | Generic menu (`DropdownMenuItem[]`) |
| `UserMenu` | Avatar menu for account actions |

Shared types: `NavItem`, `SidebarItem`.

### `@mansi-manhas/user-profile-ui`

| Component | Purpose |
| --- | --- |
| `UserProfileCard` | A summary card for a user |
| `UserAvatar` | An avatar with presence status (`UserPresenceStatus`) |
| `UserDetails` | A key/value list of user details |
| `ProfileHeader` | A profile page header |
| `ProfileForm` | An editable profile form (`ProfileFormData`) |
| `AccountSettings` | Account and notification preferences (`NotificationPreferences`) |

Shared type: `UserProfile`.

### Usage

```tsx
import { Button, CalendarField } from "@mansi-manhas/components-ui";
import { LoginForm } from "@mansi-manhas/auth-ui";
import { Breadcrumbs } from "@mansi-manhas/navigation-ui";

<Breadcrumbs trail={[{ title: "Settings" }]} />;
```

The consuming app must install the peer dependencies: `react@18.0.0`, `react-dom@18.0.0`, `@mui/material@^5`, `@emotion/react@^11`, `@emotion/styled@^11` and `react-router-dom@^6`.

To install from GitHub Packages, add this to your `.npmrc`:

```ini
@mansi-manhas:registry=https://npm.pkg.github.com/
```

### Component conventions

- Components are **named exports only**. There are no default exports.
- Components wrap MUI primitives, often `TextField`.
- They use `React.forwardRef` with a `displayName` where refs make sense.
- Accessibility is wired with `React.useId()` and `aria-describedby`.
- Form-like components take `label`, `errorMessage` and `helperText` props.
- **The public API is `src/index.ts`.** A component isn't public until it is re-exported there.

---

## Getting started

The repo uses **pnpm only**. The version is pinned to `pnpm@12.0.0` through `packageManager`.

```bash
pnpm install
pnpm build          # build all libraries (required before the demo app can type-check)
pnpm dev:demo       # http://localhost:5173
```

To work on a library with live reload, run its watcher next to the demo app:

```bash
pnpm --filter @mansi-manhas/navigation-ui dev   # tsup --watch
pnpm dev:demo
```

### Commands

| Command | What it does |
| --- | --- |
| `pnpm build` | Builds every package (tsup for the libraries, tsc + Vite for the demo app) |
| `pnpm --filter @mansi-manhas/<pkg> build` | Builds one package |
| `pnpm typecheck` | Builds everything, then runs `tsc --noEmit` in every package |
| `pnpm lint:versions` | Runs syncpack to check that peer dependency ranges are consistent |
| `pnpm run publish:verify` | Packs each publishable package and fails if any `workspace:` range survives |
| `node scripts/find-breadcrumbs-usage.mjs` | Lists which `<Breadcrumbs>` call sites still use the deprecated `items` prop |
| `node scripts/demo-legacy-consumer.mjs` | Installs navigation-ui into throwaway React 17 and 18 fixtures. Needs network access |

The repo has no test runner. Use `pnpm typecheck` and the demo app to verify changes.

---

## Safe refactoring patterns

The demo shows four kinds of breaking change and how each one is handled safely. The full walkthrough is in [`docs/demo-safe-refactoring.md`](docs/demo-safe-refactoring.md).

```mermaid
flowchart TD
    start(["Need to change a public API"]) --> q0{"Only package.json?<br/>(peer floor bump)"}
    q0 -- yes --> p4["<b>Pattern 4</b><br/>Major changeset,<br/>even with no source change"]
    q0 -- no --> q1{"Does the change fit<br/>the existing component?"}
    q1 -- "yes: a prop change" --> p1["<b>Pattern 1</b> · Breadcrumbs<br/>Add the new prop <code>trail</code>,<br/>deprecate <code>items</code>"]
    q1 -- "no: new behaviour" --> q2{"Is the old component<br/>being retired outright?"}
    q2 -- "not yet: roll out gradually" --> p2["<b>Pattern 2</b> · Sidebar → NavigationPanel<br/>New permanent name,<br/>behind a feature toggle"]
    q2 -- yes --> p3["<b>Pattern 3</b> · DatePicker → CalendarField<br/>Deprecate the whole component,<br/>ship the replacement"]
    p1 & p2 & p3 --> minor["Minor changeset"]
    minor --> later["Remove the old API in a later<br/><b>major</b> release, once usage reaches zero"]
```

The rules behind all four patterns:

- **Never use throwaway names** like `XyzNew` or `XyzV2`. Either keep the name and add a prop, or give the replacement its permanent name from day one.
- Mark deprecations with a `@deprecated` JSDoc tag, including on the `index.ts` re-export. Also log a dev-only `console.warn` **once**, guarded by `process.env.NODE_ENV`.
- Additive and deprecating changes are **minor**. Removals and peer-floor bumps are **major**.

---

## Versioning and release

Releases are managed with [Changesets](https://github.com/changesets/changesets). Every change to a published package needs a `.changeset/*.md` file (`pnpm changeset`). Don't edit versions or `CHANGELOG.md` by hand.

```mermaid
flowchart LR
    a["pnpm changeset<br/><i>describe change</i>"] --> b["pnpm changeset version<br/><i>bump + CHANGELOG</i>"]
    b --> c["pnpm build"]
    c --> d["pnpm run publish:verify<br/><i>no workspace: leaks</i>"]
    d --> e["git commit"]
    e --> f["pnpm changeset publish<br/><i>→ GitHub Packages</i>"]
    f --> g["git push"]
```

- **Always publish with pnpm** (`pnpm publish` or `pnpm changeset publish`), never `npm publish`. Only pnpm rewrites `workspace:*` to real versions. If the literal `workspace:*` ships, installs fail for every consumer.
- A package's **first** publish must be done manually: `cd packages/<name> && pnpm publish --no-git-checks`. GitHub Packages returns 404 for unknown packages, and Changesets treats that as fatal.
- The CI release workflow is currently disabled and saved as `.github/workflows/release.yml.txt`. See [`docs/pending.md`](docs/pending.md) for details.

---

## Repository layout

```
.
├── packages/
│   ├── components-ui/     # base primitives
│   ├── auth-ui/           # auth forms
│   ├── navigation-ui/     # navigation components
│   ├── user-profile-ui/   # profile components
│   └── demo-app/          # Vite consumer app (private)
├── scripts/               # audit, publish-verify, legacy-consumer scripts
├── docs/                  # talk walkthrough, command reference, open issues
├── .changeset/            # pending changesets
├── .syncpackrc            # peer-range consistency rules
└── tsconfig.base.json     # shared TS config
```

## Further reading

- [`docs/demo-safe-refactoring.md`](docs/demo-safe-refactoring.md): the full walkthrough of the four refactoring patterns
- [`docs/important_commands.md`](docs/important_commands.md): the full command reference
- [`docs/pending.md`](docs/pending.md): open problems, including CI publishing
