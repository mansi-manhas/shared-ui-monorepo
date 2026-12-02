---
"@mansi-manhas/components-ui": patch
"@mansi-manhas/auth-ui": patch
"@mansi-manhas/navigation-ui": patch
"@mansi-manhas/user-profile-ui": patch
---

Widen the `react` and `react-dom` peer dependencies from exactly `18.0.0` to `^18.0.0`. Apps on any React 18 minor (e.g. 18.3.1) no longer get a peer dependency conflict on install. The floor is unchanged, so nothing that installs today breaks, and consumers don't need to do anything.
