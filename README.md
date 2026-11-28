# shared-ui-monorepo

This is a demo repo. It shows how one **monorepo** can hold several **UI libraries** and publish them as separate npm packages.

- The libraries are built with **React 18 + MUI v5**.
- They are published privately to GitHub Packages under the `@mansi-manhas` scope.
- A Vite **demo app** in the same repo uses all of them, so you can see every component running.

The repo also backs the talk **"Safe Refactoring: The Cost of Change at Scale."** Some components show, in working code, how to replace an API without breaking the apps that use it. See [Safe refactoring patterns](#safe-refactoring-patterns).

### Why teams build a repo like this

In a real company, many apps need the same UI: the same buttons, the same login form, the same navbar. Without a shared library, each team copies the code, and the copies drift apart.

A shared UI monorepo fixes that. You create one when:

- **Several apps need the same components.** For example, a customer app, an admin panel and a marketing site.
- **You want one design system.** One place decides what a button or a form looks like.
- **Different teams own different parts of the UI.** Auth, navigation and profile can be separate packages with separate owners.
- **Apps need to upgrade on their own schedule.** Each app picks the version it wants, so one release doesn't force everyone to change at once.

### Pros and cons

| Pros | Cons |
| --- | --- |
| Write a component once, use it in every app. | More setup: build tools, versioning, a package registry. |
| All UI looks and behaves the same across apps. | A breaking change in a shared package can break many apps. You must version carefully. |
| Packages live in one repo, so a change across packages is one PR. | Consumers must rebuild and upgrade to get fixes. A fix isn't live until they do. |
| Each package has its own version, so apps can upgrade slowly. | Apps can fall behind and run old versions for a long time. |
| Shared tooling: one TypeScript config, one lockfile, one release flow. | Peer dependencies (React, MUI) must match across all packages and apps. |

---

## Packages

| Package&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; | Version | What it contains |
| --- | --- | --- |
| [`@mansi-manhas/components-ui`](packages/components-ui) | 3.2.0 | Basic, accessible building blocks. The base package. It has no internal dependencies. |
| [`@mansi-manhas/auth-ui`](packages/auth-ui) | 3.2.0 | Login, signup and password-recovery forms. |
| [`@mansi-manhas/navigation-ui`](packages/navigation-ui) | 3.2.0 | Navbar, sidebar, navigation panel, breadcrumbs, tabs and menus. |
| [`@mansi-manhas/user-profile-ui`](packages/user-profile-ui) | 3.2.0 | Profile cards, headers, forms and account settings. |
| [`@mansi-manhas/demo-app`](packages/demo-app) | private | A Vite + react-router app that uses every library. Never published. |

---

## Architecture

### Package dependency graph

`components-ui` is the base. Each domain package depends on it through `workspace:*` and uses some of its components. The demo app depends on all four libraries. All packages share one set of **peer dependencies**, which the app that uses them must install.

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

    subgraph peers["Peer dependencies (installed by the consumer)"]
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

Solid arrows are `workspace:*` dependencies. Dotted arrows are peer dependencies. Peer dependencies are never bundled.

### Build pipeline: source → `dist/` → consumers

Each library is built with **tsup** from one entry file, `src/index.ts`. Peer dependencies are marked `external`, so they are not bundled. In the domain packages, `components-ui` is `external` too.

```mermaid
flowchart LR
    src["src/index.ts<br/><i>public API</i>"] --> tsup(["tsup"])
    tsup --> cjs["dist/index.js<br/>CJS"]
    tsup --> esm["dist/index.mjs<br/>ESM"]
    tsup --> dts["dist/index.d.ts<br/>types"]
    cjs & esm & dts --> pkg["package.json<br/>main · module · types · exports"]
    pkg --> consumer["Dependent packages<br/>& demo-app"]
```

> **Important:** other packages read the **built** `dist/` folder, not the source. `dist/` is not committed to git. After you edit a library, rebuild it (`pnpm --filter <pkg> build`). Until you do, other packages still see the old code. That is why `pnpm typecheck` builds everything first.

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

`AppLayout` has a switch, "New grouped navigation (beta)". It swaps between the old `Sidebar` and its replacement `NavigationPanel` while the app runs. `ShowcasePage` shows the deprecated components next to their replacements.

---

## Components

### `@mansi-manhas/components-ui`

| Component | Purpose |
| --- | --- |
| `Button` | Variants and sizes (`ButtonVariant`, `ButtonSize`) |
| `Input` | A `TextField` wrapper with `label` / `errorMessage` / `helperText` |
| `Select` | A select field built from `SelectOption[]` |
| `CalendarField` | A date field built on `TextField`, with error and helper text |
| `DatePicker` | ⚠️ **Deprecated.** Use `CalendarField` |
| `Checkbox` | A checkbox with a label |
| `Radio` | A radio group built from `RadioOption[]` |
| `Modal` | A dialog |
| `Card` | A content container |
| `Badge` | A status badge (`BadgeVariant`) |
| `Alert` | An inline alert (`AlertVariant`) |
| `Spinner` | A loading indicator (`SpinnerSize`) |
| `Avatar` | An image or initials avatar (`AvatarSize`) |
| `Tooltip` | A tooltip on hover or focus |

### `@mansi-manhas/auth-ui`

| Component | Purpose |
| --- | --- |
| `LoginForm` | Email and password login (`LoginFormData`) |
| `SignupForm` | Account sign-up (`SignupFormData`) |
| `ForgotPasswordForm` | Ask for a password reset (`ForgotPasswordFormData`) |
| `ResetPasswordForm` | Set a new password (`ResetPasswordFormData`) |
| `PasswordInput` | A password field with a show/hide button |
| `SocialLoginButtons` | OAuth provider buttons (`SocialProvider`, `SocialLoginOption`) |

### `@mansi-manhas/navigation-ui`

| Component | Purpose |
| --- | --- |
| `Navbar` | Top app bar |
| `NavigationPanel` | Side navigation, grouped into titled `NavigationSection`s. The permanent replacement for `Sidebar` |
| `Sidebar` | Side navigation built from a nested `SidebarItem` tree. Being replaced by `NavigationPanel` |
| `Breadcrumbs` | Breadcrumb trail. Use the `trail` prop. `items` is ⚠️ **deprecated** |
| `Tabs` | Tab bar (`TabItem[]`) |
| `DropdownMenu` | General menu (`DropdownMenuItem[]`) |
| `UserMenu` | Avatar menu for account actions |

Shared types: `NavItem`, `SidebarItem`.

### `@mansi-manhas/user-profile-ui`

| Component | Purpose |
| --- | --- |
| `UserProfileCard` | A summary card for a user |
| `UserAvatar` | An avatar with an online status (`UserPresenceStatus`) |
| `UserDetails` | A key/value list of user details |
| `ProfileHeader` | A profile page header |
| `ProfileForm` | An editable profile form (`ProfileFormData`) |
| `AccountSettings` | Account and notification settings (`NotificationPreferences`) |

Shared type: `UserProfile`.

### Usage

```tsx
import { Button, CalendarField } from "@mansi-manhas/components-ui";
import { LoginForm } from "@mansi-manhas/auth-ui";
import { Breadcrumbs } from "@mansi-manhas/navigation-ui";

<Breadcrumbs trail={[{ title: "Settings" }]} />;
```

The app that uses these packages must install the peer dependencies: `react@18.0.0`, `react-dom@18.0.0`, `@mui/material@^5`, `@emotion/react@^11`, `@emotion/styled@^11` and `react-router-dom@^6`.

To install from GitHub Packages, add this line to your `.npmrc`:

```ini
@mansi-manhas:registry=https://npm.pkg.github.com/
```

### Component conventions

- Components use **named exports only**. No default exports.
- Components wrap MUI components, often `TextField`.
- They use `React.forwardRef` with a `displayName` where refs are useful.
- Accessibility uses `React.useId()` and `aria-describedby`.
- Form components take `label`, `errorMessage` and `helperText` props.
- **The public API is `src/index.ts`.** A component is not public until it is exported there.

---

## Getting started

Use **pnpm only**. The version is pinned to `pnpm@12.0.0` in `packageManager`.

```bash
pnpm install        # install all dependencies and link the packages together
pnpm build          # build all libraries (the demo app needs this first)
pnpm dev:demo       # start the demo app at http://localhost:5173
```

To edit a library and see changes live, run its watcher in a second terminal:

```bash
pnpm --filter @mansi-manhas/navigation-ui dev   # rebuilds dist/ on every save
pnpm dev:demo
```

### Commands

| Command | What it does |
| --- | --- |
| `pnpm build` | Builds every package (tsup for the libraries, tsc + Vite for the demo app) |
| `pnpm --filter @mansi-manhas/<pkg> build` | Builds one package |
| `pnpm typecheck` | Builds everything, then runs `tsc --noEmit` in every package |
| `pnpm lint:versions` | Runs syncpack to check that peer dependency ranges match |
| `pnpm run publish:verify` | Packs each publishable package and fails if any `workspace:` range is left |
| `node scripts/find-breadcrumbs-usage.mjs` | Lists `<Breadcrumbs>` call sites that still use the deprecated `items` prop |
| `node scripts/demo-legacy-consumer.mjs` | Installs navigation-ui into test React 17 and 18 apps. Needs network access |

There is no test runner. Use `pnpm typecheck` and the demo app to check your changes.

---

## Developer workflow: edit → version → build → publish

These are the steps to change a library and release it. You **don't** edit the version in `package.json` yourself. `pnpm changeset version` does it for you.

```mermaid
flowchart LR
    a["1. Edit code<br/>in packages/&lt;pkg&gt;/src"] --> b["2. Check it<br/>pnpm typecheck<br/>pnpm dev:demo"]
    b --> c["3. pnpm changeset<br/><i>pick packages + bump type</i>"]
    c --> d["4. pnpm changeset version<br/><i>updates package.json + CHANGELOG</i>"]
    d --> e["5. pnpm build"]
    e --> f["6. pnpm run publish:verify"]
    f --> g["7. git commit"]
    g --> h["8. pnpm changeset publish"]
    h --> i["9. git push"]
```

```bash
# 1. Edit the code, then check it
pnpm typecheck
pnpm dev:demo

# 2. Record the change: pick the packages and patch / minor / major
pnpm changeset

# 3. Release
pnpm changeset version       # bumps versions in package.json, writes CHANGELOG.md
pnpm build                   # dist/ is not committed, so build before publishing
pnpm run publish:verify      # fails if a workspace:* dependency would be published
git add . && git commit -m "Version Packages"
pnpm changeset publish       # publishes to GitHub Packages
git push
```

You need a GitHub token in `~/.npmrc` to publish. Full details, first-publish steps and more diagrams are in [`docs/important_commands.md`](docs/important_commands.md).

---

## Safe refactoring patterns

The demo shows four kinds of breaking change and how to handle each one safely. The full walkthrough is in [`docs/demo-safe-refactoring.md`](docs/demo-safe-refactoring.md).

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

- **Never use temporary names** like `XyzNew` or `XyzV2`. Either keep the name and add a prop, or give the replacement its final name from day one.
- Mark deprecations with a `@deprecated` JSDoc tag, also on the `index.ts` export. Also log a dev-only `console.warn` **once**, checked with `process.env.NODE_ENV`.
- Adding or deprecating is **minor**. Removing something or raising a peer floor is **major**.

---

## Versioning and release

Releases use [Changesets](https://github.com/changesets/changesets). Every change to a published package needs a `.changeset/*.md` file (`pnpm changeset`). Don't edit versions or `CHANGELOG.md` by hand.

- **Always publish with pnpm** (`pnpm publish` or `pnpm changeset publish`), never `npm publish`. Only pnpm replaces `workspace:*` with real versions. If `workspace:*` is published as-is, installs fail for every consumer.
- A package's **first** publish must be done by hand: `cd packages/<name> && pnpm publish --no-git-checks`. GitHub Packages returns 404 for a package it doesn't know yet, and Changesets stops on that error.
- The CI release workflow is turned off. It is saved as `.github/workflows/release.yml.txt`. See [`docs/pending.md`](docs/pending.md).

---

## Repository layout

```
.
├── packages/
│   ├── components-ui/     # base components
│   ├── auth-ui/           # auth forms
│   ├── navigation-ui/     # navigation components
│   ├── user-profile-ui/   # profile components
│   └── demo-app/          # Vite app that uses the libraries (private)
├── scripts/               # audit, publish-verify and legacy-consumer scripts
├── docs/                  # talk walkthrough, command reference, open issues
├── .changeset/            # pending changesets
├── .syncpackrc            # rules for matching peer ranges
└── tsconfig.base.json     # shared TypeScript config
```

---

## Tools: pnpm and tsup

### pnpm

pnpm is a package manager, like npm or yarn. This repo uses it for two reasons:

- **Workspaces.** pnpm links the packages in `packages/*` to each other. A dependency like `"@mansi-manhas/components-ui": "workspace:*"` points to the local folder, not the registry. When you publish, pnpm replaces `workspace:*` with the real version number.
- **Speed and disk space.** pnpm stores each package version once on your machine and links to it.

**When to use it:** any repo with several packages in one place. Also any project where you want fast, strict installs.

Basics:

```bash
pnpm install                          # install everything
pnpm add <dep> --filter <pkg>         # add a dependency to one package
pnpm add -Dw <dep>                    # add a dev dependency to the repo root
pnpm --filter <pkg> <script>          # run a script in one package
pnpm -r run <script>                  # run a script in every package
```

The list of packages is in `pnpm-workspace.yaml`.

### tsup

tsup is a build tool for TypeScript libraries. It is built on esbuild, so it is fast. With a short config it produces everything a library needs:

- `dist/index.js` (CommonJS, for `require`)
- `dist/index.mjs` (ES modules, for `import`)
- `dist/index.d.ts` (TypeScript types)

**When to use it:** to build a library that other code imports. Don't use it for an app: an app needs a dev server and an HTML bundle, so use Vite for that (as the demo app does).

Basics, from `packages/navigation-ui/tsup.config.ts`:

```ts
import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],   // the one file that lists the public API
  format: ["cjs", "esm"],    // build both module formats
  dts: true,                 // generate .d.ts type files
  sourcemap: true,
  clean: true,               // empty dist/ before each build
  external: ["react", "react-dom", "@mui/material", "@mansi-manhas/components-ui"],
});
```

```bash
tsup            # build once (the package's "build" script)
tsup --watch    # rebuild on every save (the package's "dev" script)
```

`external` lists packages that tsup must **not** bundle. Peer dependencies always go here. If they were bundled, the app would load two copies of React.

---

## Is this a microfrontend architecture?

**No.** This is a **shared component library** monorepo.

| | This repo | Microfrontends |
| --- | --- | --- |
| What is shared | npm packages with components | Whole, separately running apps |
| When they are combined | At **build time**. The app installs the packages and bundles them. | At **run time**. The browser loads each app from its own URL. |
| Deployment | One app, one deploy. A library update needs the app to upgrade and redeploy. | Each microfrontend deploys on its own, without redeploying the others. |
| Tools | pnpm, tsup, Changesets, npm registry | Module Federation, single-spa, import maps |

The demo app is one single app that imports libraries. The packages here are split by **domain** (auth, navigation, profile), which looks a bit like microfrontends. But they are not deployed or loaded on their own.

The two ideas work well together. In a microfrontend setup, every microfrontend can install these same packages, so they all look the same.

---

## Further reading

- [`docs/demo-safe-refactoring.md`](docs/demo-safe-refactoring.md): the full walkthrough of the four refactoring patterns
- [`docs/important_commands.md`](docs/important_commands.md): the full command reference
- [`docs/pending.md`](docs/pending.md): open problems, including CI publishing
