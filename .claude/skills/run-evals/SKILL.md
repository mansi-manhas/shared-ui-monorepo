---
name: run-evals
description: Run a skill's eval suite (claude plugin eval) in an isolated git worktree that holds a full copy of the monorepo, so nothing from the run touches the checkout you work in. Use for "run the evals for <skill>", "benchmark <skill>", "re-run the eval", or any time an eval case is executed or debugged. Not for writing new eval cases (that's skill authoring), and not for the repo's own build or typecheck.
---

# Run evals

Every eval run, and every test or command that belongs to it, happens inside a worktree. The main checkout is never the eval's working directory, never receives its results, and never gets scaffold or case edits made just for the run. Each case's run directory must hold a full copy of the monorepo. A run against an empty directory is invalid: the agent has no packages, READMEs or skills to work on, so its scores mean nothing.

## Steps

1. **Create the worktree** from the current `HEAD` (so the skill under test is the version you're on), with a new branch:

   ```bash
   git worktree add -b eval/<skill>-<YYYYMMDD> .claude/worktrees/eval-<skill> HEAD
   ```

   `.git/worktrees` is read-only in the sandbox, so run `git worktree add`/`remove` outside it. If the worktree already exists from an earlier run, reuse it after checking `git -C <worktree> status` is clean, or create one with a new suffix.

   If the run must include uncommitted changes to the skill, copy those files into the worktree. Don't commit them on the branch you're working on.

2. **Give every case a monorepo scaffold.** In the worktree, each `evals/<case>/case.yaml` of the skill must have:

   ```yaml
   context:
     scaffold_script: copy-monorepo.sh
   ```

   and `evals/<case>/copy-monorepo.sh` must be a symlink to this skill's [`scripts/copy-monorepo.sh`](scripts/copy-monorepo.sh) (relative link, e.g. `ln -s ../../../run-evals/scripts/copy-monorepo.sh`). The script copies the worktree's files into the run directory (without `.git`, `node_modules`, `dist`, other worktrees, eval results or `.env*`). Then it clones `node_modules` from the main checkout, runs `pnpm install --frozen-lockfile --prefer-offline` to fill in anything missing, and makes a `baseline` commit.

   A case that already has its own `scaffold_script` (e.g. release-check's `place-files.sh`) must call `copy-monorepo.sh` first when its run directory has no `package.json`. Don't replace that script.

3. **Dry-run the scaffold** once before spending on the real run. Run it outside the sandbox, because `pnpm install` can't reach the registry from inside:

   ```bash
   T=$(mktemp -d "$TMPDIR/scaf.XXXX") && cd "$T" && bash <worktree>/.claude/skills/<skill>/evals/<case>/copy-monorepo.sh \
     && ls packages && git log --oneline && pnpm typecheck; cd /; rm -rf "$T"
   ```

   Don't start the eval unless `packages/` is populated, there's a `baseline` commit and typecheck passes.

4. **Run the eval from the worktree**, outside the sandbox (it spawns `claude` children and needs the network), in the background:

   ```bash
   cd .claude/worktrees/eval-<skill> && claude plugin eval .claude/skills/<skill> \
     --scaffold --trust-plugin --allow-tools Bash Write Edit -j 3 --no-publish --runs 1 \
     --json "$PWD/.claude/skills/<skill>/evals/results/run-<n>.json"
   ```

   Pass the target as a relative path inside the worktree, not the main checkout's path. Otherwise the eval reads the main checkout's skill and writes its results there.

   **Always pass `--runs 1`** (one run per case and arm) unless the user explicitly asks for more runs, e.g. "3 runs" or "check variance". Without it, the CLI defaults to 3 runs per case, which triples the cost and the hit on the user's usage limit. Add `--case <glob>` or `--ablation none` to cut cost further when the user asks for a quick check.

5. **Check the run is valid before reporting scores.** In the JSON, count runs with a non-empty `error`. API errors (rate or usage limits, auth) score 0 without grading. If any occurred, report how many and the error text, and offer a re-run. Don't present those scores as the skill's performance. Look for scaffold failures too: a run whose working directory had no `packages/` is invalid.

6. **Report** per case: score with the skill, without it, and the delta. With one run per case these are single samples, so say so and don't read small deltas as real differences. Name the failing graders. Give the report path in the worktree (`evals/results/<timestamp>/report.html`).

## Rules

- Never run `claude plugin eval`, a scaffold script or an eval case's commands with the main checkout as the working directory.
- Never write eval results, scaffold edits or case edits made for a run into the main checkout. They stay in the worktree until the user asks to bring a change over.
- Don't commit or push in the worktree unless asked. Don't remove the worktree unless the user asks: the results and report live in it.
- If the main checkout has no `node_modules`, ask the user to run `pnpm install` there first instead of installing into it yourself.
