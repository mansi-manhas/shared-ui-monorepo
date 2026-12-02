# Eval pending: new-component skill in a worktree

Status (2026-12-02): running the new-component evals in a worktree has not succeeded yet. I'll come back to it later.

## Where things are

- Worktree: `.claude/worktrees/eval-new-component` (branch `eval/new-component-20261202`, from `main` at `dc7cd08`)
- Changes in the worktree, not committed:
  - `context.scaffold_script: copy-monorepo.sh` in each of the 3 `case.yaml`
  - `evals/copy-monorepo.sh`, plus a symlink to it in each case folder
  - `adds-divider-primitive-to-components-ui/graders/06-minor-changeset-components-ui-only.md`, rewritten as a deterministic `tool_used` grader
  - new grader `06b-changeset-omits-demo-app.md`
- Main checkout, not committed: `.claude/skills/run-evals/` (with `scripts/copy-monorepo.sh`) and `.claude/skills/parallel-subagents/`
- Results and reports: `.claude/worktrees/eval-new-component/.claude/skills/new-component/evals/results/`

## What the last check run showed

- **Changeset grader: fixed.** `06` and `06b` passed again. They no longer depend on the judge seeing the file.
- **pnpm: still broken.** The agent reported "pnpm doesn't run in this environment (its launcher can't find its own files)" and fell back to `tsc` and `tsup`. The scaffold puts a wrapper at `<eval home>/.local/bin/pnpm`, but it isn't ending up first on the agent's PATH. That fix was a guess based on how my shell behaves locally, and the eval agent's environment doesn't match it.
- **Usage limit.** The judge calls for 4 of the 8 graders hit the 5-hour limit. That run's score of 0.38 means nothing.

## Next steps

1. **Find out what the eval agent's shell actually sees.** Add a throwaway case that only runs `echo $HOME; echo $PATH; which pnpm; ls -la ~/.local/bin`. It costs a few cents and replaces guessing with facts. Then put the pnpm wrapper on a folder that is really on that PATH. If nothing is reachable, the fallback is to tell the agent where pnpm is. That changes the test, so decide before doing it.
2. **Re-run the full new-component suite with `--runs 1`:** 3 cases, with and without the skill. Estimated $3–4, compared with $10.79 at 3 runs.
3. **Bring the fixes over from the worktree:** the 3 `case.yaml` scaffold entries, the `copy-monorepo.sh` symlinks and the two new changeset graders. Commit them on a new branch off `main`, with the `run-evals` and `parallel-subagents` skills. Don't commit or push until asked.


## Why eval runs take so long and use so many tokens

Numbers from the full run on 2026-12-02 (`results/run2.json`, 3 runs per case, with `-j 3`):

| Case | Arm | Turns per run | Seconds per run | Agent cost (3 runs) | Judge cost (3 runs) |
|---|---|---|---|---|---|
| adds-divider | with skill | 15, 16, 15 | 151, 161, 145 | $1.67 | $0.62 |
| adds-divider | without | 20, 16, 20 | 192, 191, 197 | $2.09 | $0.68 |
| domain-component | with skill | 17, 15, 20 | 271, 264, 268 | $2.21 | $0.51 |
| domain-component | without | 20, 17, 17 | 220, 200, 210 | $2.62 | $0.51 |
| replacement-component | with skill | 6, 6, 6 | 61, 58, 63 | $0.68 | $0.12 |
| replacement-component | without | 6, 20, 19 | 65, 152, 158 | $1.53 | $0.11 |

Total: 17.6 minutes. The report's `costUsd` ($10.79) equals the sum of the agent runs, so the judge calls look like another ~$2.55 on top: about $13.30 for one 3-case suite.

What drives it:

1. **Multiplication.** 3 cases × 3 runs × 2 arms (with and without the skill) = **18 full agent sessions**. With `--ablation` defaulting to with-without, every run is paid for twice. 3 runs per case triples it again.
2. **Each run is a real feature build on the default model (Opus).** Adding a component touches 6+ files: the component, the index, tsup config, the showcase, two READMEs and a changeset. Then come builds and typechecks. That's 15–20 turns. Every turn re-sends the growing context (CLAUDE.md files, rules, the skill, every file read so far). One Divider run read about **240K cached input tokens** and wrote only about 4.6K output tokens. Input dominates.
3. **LLM judges are run three times on the whole trace.** Each `llm` grader with `focus: trace` gets the full transcript (61–83 KB per run), and every verdict is 3 judge votes ("judge votes: PASS PASS PASS"). Divider has 6 such graders: about 18 judge calls per run on roughly 17K tokens each, so over 300 judge calls across the suite.
4. **The baseline arm is slower and more expensive.** Without the skill, the agent explores more: 20 turns instead of 6 on the replacement case, and 30–50 % more cost on the others.
5. **A broken environment wastes turns.** pnpm doesn't work inside the eval, so every agent spends turns finding out, then running `tsc`/`tsup` by hand, then explaining why the demo-app typecheck fails. Those turns cost money and also sink grader 07.
6. **Wasted runs.** The first full run lost 15 of 18 runs to the 5-hour usage limit; they were paid for and scored 0. One verification run lost 4 of 8 grader calls the same way. The old changeset grader could never pass, because the judge never saw the file. Every run paid for a verdict that meant nothing.
7. **It's slow to watch.** The output is piped through `tail`, so nothing shows until all runs finish. `-j 3` is about the most that's safe on one account, because all the agent sessions share the user's rate limit.

The scaffold itself is not the problem: copying the monorepo and installing deps takes about 4 seconds per run.

## How to make it faster and cheaper

**While iterating (fixing graders, scaffold or environment):**
- **One case, one run, no baseline:** `--case '<name>' --runs 1 --ablation none`. That's 1 agent session instead of 18, about $0.40 instead of about $13.
- **A cheaper agent model for plumbing checks:** `--model sonnet` (or haiku) when checking that the scaffold, pnpm and graders work. Keep the default model for runs whose scores matter.
- **A smoke-test case for the environment:** a 1-turn case that prints `$HOME`, `$PATH`, `which pnpm` and runs `pnpm --version`. Fix the environment with that before spending on real cases.
- **A cost ceiling:** `--max-cost-usd 5` stops a broken run early.
- **Check the usage limit before starting:** the last full run started with the 5-hour window already 84 % used.

**Graders:**
- **Use deterministic graders where possible:** `file_exists`, `regex` and `tool_used`, as done for the changeset grader. They are free, instant and can't misjudge. Good candidates: the component file exists (`file_exists`), the per-component MUI import (`regex`), the index re-export (`regex`), and both README rows (`regex`).
- **Narrow what the judge reads:** for the graders that must stay `llm`, use `focus: {source: file, path: ...}` on the known file (for example `packages/components-ui/src/components/Divider.tsx`) instead of the whole trace. That's a few KB per vote instead of about 67 KB, and the verdicts become more reliable.
- **Merge overlapping graders** so the judge reads the same evidence once, not six times.

**Cases:**
- **Lower `max_turns` and `timeout_seconds` to what each case needs:** the replacement case finishes in 6 turns, but it's allowed 40 turns and 1200 s.
- **Consider pre-building in the scaffold** (`pnpm build`), so the agent's demo-app typecheck doesn't fail on missing `dist/` from other packages. That's a realism trade-off: decide whether the agent should be expected to build every package itself.

**Process:**
- **Default to 1 run per case** (now in the `run-evals` skill and in memory). Use 3 runs only when checking variance, and only with the baseline arm for the final comparison.
- **Write the eval's log to a file instead of piping it through `tail`,** so progress can be checked while it runs.
- **Run the baseline arm only when the skill changes,** not on every grader or scaffold tweak.
