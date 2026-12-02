# demo-app

This app consumes the four `@mansi-manhas/*` libraries. It is private and is never published.

- Don't add a changeset for changes made only here. Changesets are for published packages.
- `build` runs `tsc --noEmit && vite build`.
- Layout: routes are in `src/App.tsx`. `src/layout/RequireAuth.tsx` guards them using the mock session in `src/state/SessionContext.tsx`, with fixture data in `src/data/mockUser.ts`. `src/layout/AppLayout.tsx` has the live toggle between `Sidebar` and `NavigationPanel`.
- `src/pages/ShowcasePage.tsx` shows deprecated and replacement components side by side on purpose, to demonstrate the safe-refactoring patterns. Don't migrate it away from `DatePicker`, Breadcrumbs `items`, or `Sidebar`.
- Its dependencies use real version ranges (`^`). The exception is react/react-dom, which stay pinned at exactly `18.0.0` so the demo runs against the libraries' peer floor.
