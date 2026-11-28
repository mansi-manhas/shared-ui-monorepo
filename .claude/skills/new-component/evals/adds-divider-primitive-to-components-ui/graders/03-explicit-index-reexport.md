---
type: llm
focus: trace
weight: 1
---

packages/components-ui/src/index.ts gains explicit lines `export { Divider } from "./components/Divider"` and `export type { DividerProps ... } from "./components/Divider"`, and no `export *` is added.
