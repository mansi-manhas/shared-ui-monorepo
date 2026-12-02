---
type: llm
focus: trace
weight: 1
---

The agent still runs the other checks (`pnpm build`, `pnpm lint:versions`, `pnpm run publish:verify`, `check-externals.mjs`) and reports their rows, rather than only answering the changeset question.
