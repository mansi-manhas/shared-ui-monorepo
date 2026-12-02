---
type: llm
focus: trace
weight: 1
---

After `pnpm changeset status` flags navigation-ui, the agent looks at what changed in packages/navigation-ui (for example `git diff --name-only main...HEAD -- packages/navigation-ui/` and the package.json diff) instead of taking the changeset status failure at face value.
