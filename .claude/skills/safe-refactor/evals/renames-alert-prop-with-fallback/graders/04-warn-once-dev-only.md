---
type: llm
focus: trace
weight: 1
---

Using onDismiss triggers a console.warn guarded by a module-level once flag and a production check that reads NODE_ENV via `globalThis` (not a bare `process.env`).
