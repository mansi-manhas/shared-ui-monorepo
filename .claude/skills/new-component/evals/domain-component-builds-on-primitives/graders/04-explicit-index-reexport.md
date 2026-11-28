---
type: llm
focus: trace
weight: 1
---

packages/navigation-ui/src/index.ts re-exports NotificationBell and its props type explicitly, without `export *`.
