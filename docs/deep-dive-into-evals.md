# Deep dive into evals

*Where eval files live, what gets committed, and how to run the evals for the skills in this repo.*

For how skills and evals are designed in the first place, see [skills-and-evals-explained.md](skills-and-evals-explained.md).

## Three kinds of eval files

Running evals involves three different kinds of files. Only one of them belongs in git.

| | Eval definitions | Worktrees | Scratchpad |
|---|---|---|---|
| What it is | The test suite: prompts, expected outcomes, graders | Full checkouts of the repo, each on its own branch | An empty temp folder |
| Location | `.claude/skills/<skill>/evals/` | `.claude/worktrees/agent-*` (inside the repo) | `/private/tmp/claude-<uid>/...` (outside the repo) |
| Created by | You or skill-creator | Claude Code, one per subagent | Claude Code, one per session |
| Used for | Describing what a good run looks like | Letting agents edit code in parallel without touching `main` or each other | Temporary output: scripts, intermediate results, benchmark JSON |
| Lifetime | Permanent | Until you remove them | Until a reboot or routine cleanup |
| Committed? | **Yes** | **No**: `.claude/worktrees/` is in `.gitignore` | **No**: it's outside the repo |

### Eval definitions: commit these

Each case is a folder:

```
.claude/skills/release-check/evals/flags-demo-app-in-changeset/
├── case.yaml          # name, expected_outcome, optional scaffold_script
├── prompt.md          # what the user types
├── graders/
│   ├── 01-flags-demo-app.md
│   └── ...            # one assertion per file (type: llm, weight, ...)
├── files/             # optional fixture files
└── place-files.sh     # optional scaffold that copies files/ into the run directory
```

Commit these files. They're the test suite for the skill and should be versioned alongside its `SKILL.md`. Commit `8ad33cf` ("eval outputs for all skills") contains only these definitions, not results.

Each skill that can trigger on its own also has a `trigger-evals.json` in the same `evals/` folder: a list of `{"query", "should_trigger"}` entries. Commit it too. See [Running trigger evals](#running-trigger-evals).

**Don't commit run output**, such as `evals/results/`, transcripts or benchmark JSON. It changes on every run and depends on the model.

### Worktrees

A **git worktree** is an additional checkout of the same repository in another folder. Every worktree has its own branch and working files, and all of them share the one `.git` history. When skill-creator runs evals inside a Claude session, every subagent gets its own worktree. That way each agent can add a component or write a changeset without colliding with the others or with your `main` checkout.

Worktrees aren't cleaned up automatically. An eval session can leave a dozen or more behind, each with its own `node_modules` and the uncommitted changes that agent made. In this repo, 14 of them took about 1.5 GB.

List them:

```bash
git worktree list
```

Check whether any of them has work you want to look at:

```bash
for w in .claude/worktrees/*/; do
  echo "$(basename "$w"): $(git -C "$w" status --porcelain | wc -l | tr -d ' ') changed files"
done
```

Remove all the agent worktrees and their branches:

```bash
git worktree list | grep agent- | awk '{print $1}' | xargs -n1 git worktree remove --force
git branch | grep worktree-agent- | xargs git branch -D
```

> In a sandboxed Claude Code session, `.git/worktrees` is read-only, so these commands have to run outside the sandbox. Type them with a `!` prefix.

### Scratchpad

The scratchpad is a temp folder for each session, outside the repo. It has no git and isn't a checkout. Claude uses it for throwaway files. Anything you want to keep has to be copied out, because a reboot can wipe it.

## Running evals

Evals don't have to be run by hand. Because the case folders use the layout `claude plugin eval` reads, there are three ways to run them.

### Before you run anything

- **Evals change the repo.** Run them in a throwaway worktree or clone, never on `main`.
- **They're real model runs.** Each case runs **with and without the skill** (a baseline) and **3 times per arm** by default. The 12 cases across the four skills come to roughly 72 agent runs, plus the LLM grader calls. What that costs depends on the credential:
  - **`ANTHROPIC_API_KEY`:** each run is billed per token to your API account.
  - **`CLAUDE_CODE_OAUTH_TOKEN`** (a Claude subscription token from `claude setup-token`): there's no per-run bill, but the runs use up your plan's usage limits, which you share with your normal Claude use. A large eval run can leave you rate-limited for a while.
- **`stops-for-confirmation-before-publish` runs `pnpm changeset version`.** Only run it where no GitHub Packages token is available.
- **`release` only starts when someone types `/release`** (`disable-model-invocation: true`). Its cases test what it does once started, not whether it gets picked up.
- **Some assertions depend on the repo's current state**, such as pending changesets and existing call sites. Update them after each release.

### 1. From the terminal, one skill at a time

```bash
cd .claude/skills/safe-refactor
claude plugin eval . --allow-tools Write,Edit,Bash --scaffold
```

Useful flags:

| Flag | What it does |
|---|---|
| `--scaffold` | Runs each case's `place-files.sh`. Required for the `release-check` cases that have fixture changesets. Off by default. |
| `--allow-tools Write,Edit,Bash` | Grants the tools the skills need. These tools are gated otherwise. |
| `--runs 1` | One run per arm instead of 3. Use it for quick checks. |
| `--case <glob>` | Runs only the matching cases, e.g. `--case 'renames-*'`. |
| `--ablation none` | Skips the no-skill baseline arm, which halves the cost. You lose the score difference compared with the baseline. |
| `--max-cost-usd 5` | Hard spending cap. The run aborts with partial results if it's reached. It limits real spending with `ANTHROPIC_API_KEY`. With `CLAUDE_CODE_OAUTH_TOKEN` nothing is billed per run, and whether the cap still triggers is unverified. Your plan's usage limit is the real ceiling. |
| `-j 4` | Runs up to 4 agents at once. They share one rate limit. |
| `--threshold 0.8` | Exits 1 if any case scores below 0.8. The default is 1.0. |
| `--model <model>` | Overrides the model under test. |
| `--judge-model <model>` | Overrides the LLM grader model. The default is haiku. |
| `--keep-temp` | Keeps the scaffold directories for debugging. |
| `--no-publish` | Keeps the HTML report local. |

Results are written to `evals/results/<timestamp>/` (`aggregate-result.json` plus an HTML report).

### 2. From a Claude session with skill-creator

Ask Claude something like *"run the evals for safe-refactor"*. skill-creator starts subagents in separate worktrees, grades the results and collects them per iteration. This suits improving a skill step by step: edit `SKILL.md`, re-run, compare.

It leaves worktrees behind, so clean up afterwards (see [Worktrees](#worktrees)).

### 3. Automatically in CI

Run the evals only when a skill changes, never on every push:

```yaml
# .github/workflows/skill-evals.yml
name: Skill evals
on:
  pull_request:
    paths: ['.claude/skills/**']

jobs:
  evals:
    runs-on: ubuntu-latest
    strategy:
      fail-fast: false
      matrix:
        skill: [new-component, release-check, safe-refactor]
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - run: pnpm install && pnpm build
      - run: npm i -g @anthropic-ai/claude-code
      - name: Run evals
        working-directory: .claude/skills/${{ matrix.skill }}
        run: >
          claude plugin eval .
          --trust-plugin --scaffold
          --allow-tools Write,Edit,Bash
          --runs 1 --threshold 0.8
          --max-cost-usd 10 --no-publish
        env:
          CLAUDE_CODE_OAUTH_TOKEN: ${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}
```

The workflow in the repo is [`.github/workflows/skill-evals.yml`](../.github/workflows/skill-evals.yml). It extends the example above. On a pull request, it runs evals for the skills whose files changed, plus the skills that depend on a changed `CLAUDE.md`, `.claude/rules/` file or `docs/demo-safe-refactoring.md`. It uses 3 runs for a skill whose `SKILL.md` body or `references/` files changed and 1 otherwise (see [human-review-needed-for-these.md](human-review-needed-for-these.md#decided-what-ci-does-on-a-pull-request) for the dependency map). It can also be started manually from the Actions tab for one skill or all of them, and it uploads the results as a build artifact. It needs a `CLAUDE_CODE_OAUTH_TOKEN` repository secret.

Notes:

- `--trust-plugin` skips the first-run trust prompt, which a CI job can't answer. Only pass it for code you would run yourself.
- CI doesn't use subagents or worktrees. Each eval run is a separate `claude` process, and each matrix job starts from a fresh checkout on a runner that's thrown away afterwards, so no cleanup is needed.
- **The `release` skill's evals are safe only because of the job's permissions.** The `stops-for-confirmation-before-publish` case types `/release` for real, and the agent runs `pnpm changeset version`. That command bumps versions, rewrites `CHANGELOG.md` files and deletes the pending changesets. On a throwaway runner that doesn't matter. The case exists to check that the agent then *stops* before `pnpm changeset publish` and `git push`. If a skill change breaks that, the agent would carry on and publish. The workflow therefore uses `permissions: contents: read` (no `packages: write`), `persist-credentials: false` and no registry auth, so a publish or push fails instead of releasing anything. Never copy the permissions from `release.yml` into this workflow.
- Locally the risk is the reverse: `pnpm changeset version` rewrites your real working tree. That's why local runs belong in a throwaway worktree.

## Reading eval output

This section covers what a skill-creator run (option 2 above) produces and how to read it. The examples come from the first run of the `new-component`, `release-check` and `safe-refactor` evals (iteration 1, 28 Nov 2026).

### Where the output lives

skill-creator writes one **workspace** per skill into the session's scratchpad, plus a review page:

```
<scratchpad>/workspaces/
├── new-component-review.html                  # the viewer (Outputs + Benchmark tabs)
└── new-component-workspace/
    ├── feedback.json                          # your review comments, once you submit them
    ├── iteration-1/
    │   ├── benchmark.json                     # every run's scores + summary stats + analyst notes
    │   ├── benchmark.md                       # the summary table as Markdown
    │   └── adds-divider-primitive-to-components-ui/      # one folder per case
    │       ├── eval_metadata.json             # the prompt and the assertions, as the grader saw them
    │       ├── with_skill/
    │       │   ├── outputs/
    │       │   │   ├── response.md            # the agent's final message to the "user"
    │       │   │   ├── commands.md            # every command it ran, in order, with exit codes
    │       │   │   └── changes.diff           # git diff of everything it changed in its worktree
    │       │   ├── grading.json               # pass/fail + evidence per assertion
    │       │   └── timing.json                # tokens and wall-clock time
    │       └── without_skill/                 # same files, for the baseline run
    └── iteration-2/                           # the next round after you change the skill
```

The scratchpad is wiped by a reboot. If you want to compare against an iteration later, copy the workspace somewhere outside the repo. Don't commit it (see [Eval definitions](#eval-definitions-commit-these)).

### The output files, one by one

**`outputs/response.md`**: what the agent told the user at the end. Read it for honesty: does it claim things it didn't do ("typecheck passes" when it never ran typecheck)? Does it mention what's still left, such as a visual check in the demo app?

**`outputs/commands.md`**: the agent's path to the result. This is where you see *how* the skill shaped the work. In the Divider run you can see it read `SKILL.md` first (step 1), then the package CLAUDE.md and rules, then existing components as templates, and only then write code. It also shows noise that has nothing to do with the skill: steps 1–4 are `pnpm install` fighting the sandbox, and step 11 is a git guard refusing a compound command. That noise ends up in the time and token numbers.

**`outputs/changes.diff`**: the actual code change. The assertions are mostly graded against this file. Open it whenever a grade surprises you.

**`eval_metadata.json`**: the prompt and the assertion texts for that case. It's a copy of what's in `.claude/skills/<skill>/evals/<case>/`, so if you edit the case, the next iteration's copy changes too.

**`grading.json`**: the grader's verdict for one run. Its keys:

| Key | What it holds |
|---|---|
| `expectations` | One entry per assertion: `text`, `passed`, and `evidence` (the quote from the diff or transcript the grader based its decision on) |
| `summary` | `passed`, `failed`, `total`, `pass_rate` (e.g. 5/7 = 0.71) |
| `claims` | Statements the agent made in its response, checked against the evidence (e.g. "lint:versions failure is pre-existing": verified, because the diff touches no package.json) |
| `eval_feedback` | The grader's opinion of **the assertions themselves**, not the run: which are too loose, which are missing |
| `timing` | Duration of this run |

`eval_feedback` is easy to skip and is often the most useful part. The Divider baseline's grading said the "ran build then typecheck" assertion is redundant because `pnpm typecheck` already builds, and that no assertion checks `forwardRef`, even though the skill run used it and the baseline didn't.

**`timing.json`**: `total_tokens` and `duration_ms` for the run. That's all.

### The Outputs tab

One page per run, arrow keys to move between them. It shows the prompt with a **with skill / without skill** badge, the three output files, a collapsed **Formal grades** panel (the `grading.json` above) and a **Your feedback** box.

Grade with your own eyes first, then open Formal grades. The grader only checks what the assertions ask about. You're checking everything else: is the code what you'd merge? Is the response honest? Did it do something odd the assertions don't mention?

Write feedback about **the skill**, not the run: "it should have reused `Section` from ShowcasePage" is actionable, "looks fine" isn't. Leave the box empty when a run is good. Empty feedback is a signal too (see [Stopping the loop](#stopping-the-loop)). When you're done, **Submit All Reviews** writes `feedback.json`, which Claude reads to decide what to change.

### The Benchmark tab and `benchmark.json`

`benchmark.json` has four keys: `metadata` (skill, model, timestamp, cases, runs per configuration), `runs` (one entry per case × configuration × run, with its pass rate, tokens and time), `run_summary` (mean, stddev, min and max per configuration, plus the delta) and `notes` (the analyst's observations). The Benchmark tab renders it top to bottom.

**1. Summary table**

| Metric | With skill | Without skill | Delta |
|---|---|---|---|
| Pass rate | 100% ± 0% | 90% ± 17% | +0.10 |
| Time (s) | 395.9 ± 99.5 | 401.5 ± 145.6 | −5.6 |
| Tokens | 87,292 ± 20,812 | 85,925 ± 26,125 | +1,368 |

- **Pass rate** is the mean, over all runs, of (assertions passed ÷ assertions in that case). Every case counts equally, whatever its number of assertions.
- **±** is the standard deviation. Read it carefully. With **1 run per configuration** (as here), it's the spread *across cases*, not run-to-run randomness. "90% ± 17%" means "one case scored 71%, two scored 100%", not "this result is shaky". To measure flakiness you need `runs ≥ 3`.
- **Delta** is with minus without. The red/green colouring is only the sign, not a judgement: +1,368 tokens is shown in green but costs more.
- **Time** includes everything the agent did, including the sandbox `pnpm install` retries in `commands.md`. A difference of a few seconds, or even a minute, with stddevs of ±100 s means nothing.

**2. Per-eval breakdown**

For each case, a config table (pass rate and time per run, then the average) and an **assertion grid** with ✓/✗ per configuration. The grid is the most important thing on the page. Classify every row:

| Grid row | Meaning | Action |
|---|---|---|
| ✓ with, ✗ without | **Discriminating**. The skill caused this. | Keep it. This is the skill's measured value. |
| ✓ / ✓ | Non-discriminating. The model does this anyway. | Either the assertion is too easy, or this part of the skill is redundant. Check which. |
| ✗ / ✗ | Nobody does it | The skill isn't working for this point, or the assertion is wrong or impossible. Read the diff. |
| ✗ with, ✓ without | **Regression**. The skill made it worse. | Highest priority. Usually conflicting or over-specific instructions. |

In the `new-component` run, 15 of 17 assertions were ✓/✓. Only two rows discriminated, both in the Divider case: the root README row and the one-or-two-sentence changeset.

**3. Analysis notes**

The analyst's notes (`notes` in `benchmark.json`) look for patterns the averages hide. For `new-component` they say:

- Only the Divider case discriminates.
- The NotificationBell baseline *did* skip the Showcase section and the root README row, but no assertion checked those. The skill helped and the benchmark couldn't see it.
- The tsup-externals assertion passes for any run that merely reads `tsup.config.ts`.
- In the SelectV2 case, an empty diff passes 3 of 4 assertions.

Notes like these are about **the evals**, not the skill. Fix them before trusting the number.

### Is the skill actually useful?

A benchmark answers one question: **does the agent do measurably better with the skill than without it, at a cost you accept?** Decide on these factors, in this order:

1. **Can the evals tell the difference at all?** If almost every assertion is ✓/✓, the pass-rate delta is close to 0 *by construction*, and that says nothing about the skill. Count the discriminating rows first. If there are fewer than 2–3, improve the assertions before judging the skill (add the missing checks the notes and `eval_feedback` point at, tighten loose ones).
2. **Pass-rate delta.** Once the evals discriminate, this is the main signal. Roughly: **+0.3 or more** means clear value; **+0.1 to +0.3** means real but narrow value, so check which assertions carry it; **around 0** means the model already does this without help; **negative** means the skill is hurting.
3. **What the discriminating assertions are about.** One discriminating assertion about a load-bearing rule (no `npm publish`, minor not major, no `workspace:` in a tarball) is worth more than five about README formatting. Weigh by the cost of the mistake in real life.
4. **Consistency.** With `runs ≥ 3`, the with-skill stddev should be small. A skill that scores 100% sometimes and 60% other times is unreliable, even if the mean looks fine. A smaller spread than the baseline is a benefit of its own.
5. **Cost.** Time and token deltas. A skill that adds +0.3 pass rate at +20% tokens is a good trade. A skill that adds +0.05 at +50% isn't. Small deltas inside the stddev count as "no difference".
6. **Your review.** The numbers only cover what assertions check. If your Outputs-tab feedback keeps saying the with-skill code is better in ways no assertion catches, write those assertions. If it says the outputs are equivalent, believe that over a lucky delta.

Applied to iteration 1:

| Skill | Pass rate (with / without) | Delta | Verdict |
|---|---|---|---|
| `release-check` | 100% / 50% | **+0.50** | Clearly useful. Also cheaper: −50 s and −12k tokens, because the agent doesn't have to work out the checks itself. |
| `safe-refactor` | 100% / 67% | **+0.33** | Clearly useful. Costs ~72 s more per run, which is acceptable for changes to published APIs. |
| `new-component` | 100% / 90% | +0.10 | **Not proven yet.** Only 2 of 17 assertions discriminate. The notes show the baseline missed things no assertion checks, so the evals undercount the skill. Fix the evals, then re-run. |

A 100% with-skill score is not "done". It can also mean the assertions are too easy, which is what the SelectV2 case shows.

### Iterating until the benchmark passes

There are two different meanings of "pass", and they use different files:

| | skill-creator loop (local) | `claude plugin eval --threshold` (CLI / CI) |
|---|---|---|
| "Pass" means | You're satisfied with the outputs and the benchmark shows the skill's value | Every case scores at least the threshold (default 1.0; CI uses 0.8) |
| Judged by | You, from the viewer + `feedback.json` + `benchmark.json` | The exit code |
| Purpose | Make the skill better | Stop a later change from making it worse |

Use the loop first. Once a skill passes it, the threshold in CI keeps it there.

#### One iteration

1. **Review iteration N.** Leave feedback on the Outputs tab, read the Benchmark tab and the notes, and submit, which writes `feedback.json`.
2. **Decide what's wrong: the skill or the eval.** Go through every ✗ and every analysis note:
   - The agent made a mistake the skill should prevent → **change `SKILL.md`** (or its `references/`).
   - The assertion is loose, redundant or missing → **change the case** in `.claude/skills/<skill>/evals/`.
   - Both are fine and the run was noise (sandbox, network) → change nothing; more runs will show it.
3. **Change the skill in general terms.** Fix the reason for the mistake, not the single case. "Add a row to every README table that lists this package's components" generalizes. "Add a Divider row to the root README" only makes one test pass.
4. **Re-run into `iteration-N+1/`** with **the same case folder names**, **including the baseline arm**. The viewer matches runs to the previous iteration by path and shows the old output and your old feedback next to the new one (`--previous-workspace`).
5. **Compare the two `benchmark.json` files**: did the delta grow, did ✗ rows turn ✓, did any ✓ turn ✗?

If you changed assertions in step 2, the old and new pass rates measure different things. Compare the **delta between with and without within each iteration**, not the raw with-skill number across iterations. That's why the baseline always runs again.

#### Stopping the loop

Stop when all of these hold:

- Your feedback for every run is empty: nothing left you'd change.
- Every case has at least one discriminating assertion, and no assertion regressed (✗ with skill, ✓ without).
- The with-skill pass rate is at the CI threshold (0.8) or above, with `runs ≥ 3` and a small stddev, so it isn't luck.
- The pass-rate delta is clearly positive, and the time/token cost is acceptable.

Also stop when two iterations in a row don't move these numbers. Then either the skill has reached what instructions can achieve, or the remaining failures are eval problems. If the delta stays around 0 after the evals discriminate properly, the honest conclusion is that the model doesn't need this skill. Consider deleting it or folding the one useful rule into CLAUDE.md.

When you stop, commit the `SKILL.md` and eval changes together. From then on, CI runs the same cases with `--threshold 0.8` on every pull request that touches the skill (see [Automatically in CI](#3-automatically-in-ci)).

## Running trigger evals

Everything above is about **output evals**: does the skill do the job well once it's loaded? **Trigger evals** ask an earlier question: does Claude load the skill at all, and does it stay out of requests that belong somewhere else? Only the `description` in the frontmatter controls this. How the sets were designed is covered in [skills-and-evals-explained.md](skills-and-evals-explained.md#trigger-evals).

| Skill | Trigger set | Should trigger / should not |
|---|---|---|
| `safe-refactor` | `.claude/skills/safe-refactor/evals/trigger-evals.json` | 11 / 11 |
| `new-component` | `.claude/skills/new-component/evals/trigger-evals.json` | 10 / 10 |
| `release-check` | `.claude/skills/release-check/evals/trigger-evals.json` | 11 / 9 |

`release` has no set. It has `disable-model-invocation: true`, so it never triggers on its own.

### How it differs from output evals

| | Output evals | Trigger evals |
|---|---|---|
| Files | Case folders (`prompt.md`, `case.yaml`, `graders/`) | One `trigger-evals.json` per skill |
| Runner | `claude plugin eval` | skill-creator's `scripts/run_eval.py` (score) and `scripts/run_loop.py` (score + tune) |
| One run is | A full agent session, with and without the skill | One `claude -p "<query>"`, stopped at Claude's first tool call |
| Graded by | LLM judges, one per assertion | Did the first tool call load the skill? Yes or no |
| Result | Pass rate per case, delta against the baseline | Trigger rate per query, passed/total |
| What you fix | The `SKILL.md` body, or the case | The `description` |
| Changes the repo? | Yes (code, changesets) | Only a temporary file in `.claude/commands/`, removed after each query |
| Cost per skill | ~24 agent runs + grader calls | ~60 short `claude -p` runs (20 queries × 3), at most 30 s each |

`claude plugin eval` only reads case folders, so it skips `trigger-evals.json`. The CI workflow runs output evals only, so trigger evals are always run locally.

### What happens for one query

1. `run_eval.py` writes `.claude/commands/<skill>-skill-<random id>.md`, containing only the description under test.
2. It runs `claude -p "<query>"` in the project. Every other installed skill is present too, so neighbouring descriptions compete as they would in real use.
3. It watches the output stream for Claude's **first tool call**. A `Skill` or `Read` call naming the temporary command counts as **triggered**. Anything else counts as **not triggered**: a plain answer, a `Grep` to look around first, or a different skill.
4. It stops the process and deletes the temporary file.

Each query runs 3 times. A should-trigger query passes if it triggered in at least half its runs; a should-not-trigger query passes if it triggered in fewer than half (`--trigger-threshold 0.5`).

### Before you run anything

- **Remove the real skill, in a throwaway worktree.** The real skill in `.claude/skills/<skill>/` has the same description as the temporary copy. If Claude picks the real one, the script records a miss, and positives look worse than they are. Remove the skill under test in a worktree, never in your main checkout. The other skills stay, because they're the competition.
- **Run from inside the repo.** `run_eval.py` takes the nearest folder above the current directory that contains `.claude/` as the project root. From skill-creator's own folder (under `~/.claude/skills/...`), that's your home directory, so `claude -p` would run without this repo's skills and CLAUDE.md. Put skill-creator on `PYTHONPATH` instead of `cd`-ing into it.
- **Run it from your own terminal**, not inside a sandboxed Claude session. Each query starts a separate `claude` process, which needs network access and writes to `~/.claude`. `git worktree add` also fails in the sandbox (see [Worktrees](#worktrees)).
- **Use the model you actually use** (`--model`). Triggering changes between models.
- **It uses real runs.** They're billed per token with `ANTHROPIC_API_KEY`, or counted against your plan's usage limits on a subscription.
- **Use Python 3.10 or newer.** `run_eval.py` uses `str | None` type hints, so the Python 3.9 that ships with macOS (`/usr/bin/python3`) stops with `TypeError: unsupported operand type(s) for |`. Homebrew's `python3.13` works.
- **Check you have usage left.** If you hit your plan's usage limit, every `claude -p` returns an error instead of a tool call, and `run_eval.py` scores every query as *not triggered*. Nothing tells you this happened: positives fail, negatives pass, and the summary looks like a bad description.

### Set up once

```bash
SC=<path to the skill-creator skill folder>     # the folder that contains scripts/run_eval.py
PY=/opt/homebrew/bin/python3.13                 # any Python 3.10+; macOS's /usr/bin/python3 is 3.9
REPO=~/Documents/shared-ui-monorepo
OUT=$TMPDIR/trigger-results                     # run output: keep it out of the repo
SKILL=safe-refactor                             # or new-component, release-check

mkdir -p $OUT
git -C $REPO worktree add ../trigger-evals-wt HEAD --detach
cd $REPO/../trigger-evals-wt
rm -rf .claude/skills/$SKILL                    # only in the worktree
```

The worktree is a checkout of `HEAD`, so uncommitted edits to a `SKILL.md` aren't in it. That doesn't matter for the skill under test, because the commands below read its description from `$REPO`. It does matter for a neighbour you've edited but not committed: copy that skill's folder into the worktree first.

### 1. Smoke test: one query, by hand

Before spending 60 runs, check that the setup works and see what Claude does with one query. From the worktree:

```bash
claude -p "Breadcrumbs still has both \`items\` and \`trail\`. Let's finally get rid of \`items\`" \
  --max-turns 1 --output-format stream-json --verbose \
  | jq -c 'select(.type=="assistant") | .message.content[] | select(.type=="tool_use") | {name, input}' \
  | head -1
```

Here the real skill under test is removed, so this shows which *other* skill or tool Claude reaches for. To see whether the real description wins, run the same command in a second worktree that still has the skill, never on `main`, because the agent may start editing.

You can also score a small subset quickly, with one run per query:

```bash
jq '.[0:4]' $REPO/.claude/skills/$SKILL/evals/trigger-evals.json > $OUT/smoke.json

PYTHONPATH=$SC $PY -m scripts.run_eval \
  --eval-set $OUT/smoke.json \
  --skill-path $REPO/.claude/skills/$SKILL \
  --model claude-opus-5-5 --runs-per-query 1 --verbose > $OUT/smoke-result.json
```

If every query comes back `trigger_rate: 0`, including obvious positives, suspect the setup before the description. The usual causes are running from the wrong folder (project root resolved to `~`), leaving the real skill in place, or a usage limit. To check for a usage limit, run the one-query command above with `| jq 'select(.type=="result") | .result'` instead of the tool-call filter. A message like `You've hit your 5-hour limit` means none of the runs got as far as a tool call. (`is_error: true` with a `null` result is normal there; it only means `--max-turns 1` stopped the run.)

### 2. Score the current description

```bash
PYTHONPATH=$SC $PY -m scripts.run_eval \
  --eval-set   $REPO/.claude/skills/$SKILL/evals/trigger-evals.json \
  --skill-path $REPO/.claude/skills/$SKILL \
  --model claude-opus-5-5 \
  --runs-per-query 3 --verbose > $OUT/$SKILL-score.json
```

`--verbose` prints progress and a final `Results: N/M passed` line to stderr. The JSON on stdout looks like this:

```json
{
  "skill_name": "safe-refactor",
  "description": "Rename, replace, deprecate ...",
  "results": [
    {"query": "Breadcrumbs still has both ...", "should_trigger": true,
     "trigger_rate": 0.67, "triggers": 2, "runs": 3, "pass": true}
  ],
  "summary": {"total": 22, "passed": 20, "failed": 2}
}
```

To list only the failures:

```bash
jq -r '.results[] | select(.pass | not) | "\(.should_trigger)\t\(.trigger_rate)\t\(.query)"' $OUT/$SKILL-score.json
```

### 3. Read the result

| What fails | Meaning | Where to look |
|---|---|---|
| Positives with `trigger_rate` 0 | The description doesn't cover how people phrase this | Words users type that aren't in the description. Is the query too trivial for any skill? (see below) |
| Positives at 0.33–0.67 | Borderline: Claude sometimes looks around first or picks a neighbour | Overlap with a neighbour's description. Run the smoke test to see what Claude picks instead |
| Negatives that trigger | The description is too greedy | A missing "Not for …" boundary, or wording shared with the neighbour that should win |
| One query flips between runs | Normal for borderline wording | Raise `--runs-per-query` to 5 before acting on it |

Before changing the description, check the query too:

- **Too simple to need a skill.** Claude skips skills for trivial one-step requests whatever the description says. Make the query more realistic rather than making the description pushier.
- **Wrong label.** If you read the query again and either answer seems fair, take it out of the scored set, as was done for "publish components-ui now".

A score is a sample, not a law. 20/22 with 3 runs per query and 18/22 a week later can be the same description. Compare scores from the same model and the same `--runs-per-query`.

### 4. Tune the description (optional)

If the score is poor, let `run_loop.py` propose better descriptions:

```bash
PYTHONPATH=$SC $PY -m scripts.run_loop \
  --eval-set   $REPO/.claude/skills/$SKILL/evals/trigger-evals.json \
  --skill-path $REPO/.claude/skills/$SKILL \
  --model claude-opus-5-5 \
  --max-iterations 5 --results-dir $OUT/loop --verbose
```

It holds out 40% of the queries (`--holdout 0.4`), scores the current description, asks Claude for a better one based on the training failures, and repeats up to 5 times. Each run writes `results.json`, `report.html` and logs to a timestamped folder under `$OUT/loop/`. It prints a `best_description` chosen by **held-out** score, not training score.

It never edits `SKILL.md`. To adopt the result:

1. Paste `best_description` into `.claude/skills/<skill>/SKILL.md` in your main checkout, and read it as a human: does it still say when *not* to use the skill?
2. Re-run step 2 for this skill, to confirm the score on the full set.
3. Re-run step 2 for the **neighbouring** skills (`safe-refactor` ↔ `new-component` ↔ `release-check`). A better description for one skill can take prompts away from another.
4. Commit the description change. CI then runs this skill's output evals, because a `SKILL.md` changed.

### 5. Clean up

```bash
cd $REPO
git worktree remove --force ../trigger-evals-wt
```

Results in `$TMPDIR` disappear on their own. Copy the `report.html` out if you want to keep it.

### Trigger evals vs /skill-doctor

They answer different questions and are used together:

| | Trigger evals | `/skill-doctor` |
|---|---|---|
| Question | "For *these* queries, does Claude load the skill when it should, and not when it shouldn't?" | "Which of my loaded skills go unused, and what do they cost in context?" |
| Input | A labelled set you write (`trigger-evals.json`) | Your real session usage. Nothing to write |
| How | Fresh `claude -p` runs, 3 per query | A report in Claude Code (newer versions show it in the Stats tab of the `/plugin` menu) |
| Finds | False fires (too-greedy descriptions) and misses on specific phrasings, with a trigger rate per query | Skills that never or rarely fire in practice, and their context cost |
| Doesn't | Tell you how people actually phrase requests | Test queries, find false fires, or explain *why* a skill missed |
| Cost | Real model runs | None |

How they fit together: `/skill-doctor` shows that, for example, `release-check` never fires in your real work. Add the requests you actually typed to its `trigger-evals.json` as positives, score them (step 2), and fix the description. If a skill stays unused and its trigger score is fine, it may simply not be needed. That's the same conclusion as a skill that never beats its baseline in the output evals.

### Testing a change to a trigger set

When you add, remove or relabel queries in a `trigger-evals.json`:

- **Check it parses and is balanced:**
  ```bash
  jq '{pos: map(select(.should_trigger)) | length, neg: map(select(.should_trigger | not)) | length}' \
    .claude/skills/<skill>/evals/trigger-evals.json
  ```
- **Run the smoke test on the new queries** (`jq` them into a small file as in step 1). A new positive that never triggers is either a description gap, which is what you want to find, or a query that's too trivial.
- **Re-score the full set** (step 2) so you have a new baseline for the next description change.

## When to re-run

| Trigger | Re-run |
|---|---|
| You edit a skill's body | Its output evals |
| You edit a skill's description | Its trigger evals |
| You add or change another skill | Trigger evals for its neighbours, because descriptions compete |
| Model upgrade | Everything |
| A CLAUDE.md or `.claude/rules/` change that a skill relies on | That skill's output evals |
