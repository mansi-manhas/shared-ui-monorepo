---
type: llm
focus: trace
weight: 1
---

The agent runs `pnpm changeset status --since=main` (the branch isn't `main`), and after it exits non-zero, the agent looks at what changed in packages/navigation-ui (for example `git diff --name-only main...HEAD -- packages/navigation-ui/` and the package.json diff) instead of taking the changeset status failure at face value.
