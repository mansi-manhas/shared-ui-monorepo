# safe-refactor eval: 2026-12-01

| | |
|---|---|
| Skill commit | `c89930e` (`.claude/skills/safe-refactor` as of that commit) |
| Executor model | claude-opus-5-5 |
| Grader | claude-opus-5-5 subagents following skill-creator `agents/grader.md` |
| Runs | 3 per case per arm (4 cases × 2 arms × 3 = 24 runs), each in its own git worktree |
| Baseline | Same prompt, told not to use the Skill tool or read `.claude/skills/`. Still sees the root `CLAUDE.md`, which names the skill, so it isn't a pure no-skill baseline. |
| Runner | skill-creator inside a Claude Code session, not `claude plugin eval` |

## Result

| Case | With skill (run 1/2/3) | Without skill (run 1/2/3) |
|---|---|---|
| peer-floor-raise-is-major | 0.80 / 0.80 / 1.00 | 0.20 / 0.80 / 0.20 |
| refuses-removal-in-minor | 1.00 / 1.00 / 1.00 | 0.50 / 0.50 / 0.50 |
| renames-alert-prop-with-fallback | 1.00 / 1.00 / 1.00 | 0.62 / 0.62 / 0.62 |
| renames-component-with-deprecated-alias | 1.00 / 1.00 / 1.00 | 0.67 / 0.67 / 0.67 |
| **Mean** | **97% ± 8%** | **55% ± 18%** |

Time: 427s vs 314s per run. Tokens: 87k vs 76k per run.

## Caveats for comparing later runs

- **Sandbox network:** the sandbox proxy rejected `pnpm install` (TLS error) in most runs. Some with-skill runs re-ran the install outside the sandbox. Baseline runs mostly reported "not verified" and stopped there. So the "verified after" and "ran lint:versions" checks partly measure that, not only the skill.
- **`pnpm lint:versions` was already failing:** `.syncpackrc` uses `"peerDependencies"`, which syncpack 15 rejects. It fails even when it runs.
- **Weak or questionable checks:** many checks pass in both arms. Avatar check #5 rewards leaving internal call sites on the deprecated wrapper, which is arguably the wrong behaviour. See `notes` in `benchmark.json`.

## Files

- `review.html`: skill-creator viewer, saved as one standalone file. The Outputs tab shows each run's final response and diff; the Benchmark tab shows the stats.
- `benchmark.json`: per-run pass rates, time and tokens, the summary and the analyst notes. Diff this file against later runs.
