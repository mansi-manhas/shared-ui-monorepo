# Human review needed for these

*This is not the final list. What a person has to look at, and when, because evals, typecheck and CI can't decide it for us.*

Evals tell you whether a skill still produces what the graders expect. They don't tell you whether the graders, the instructions or the run settings are right. That part needs a human.

Related: [deep-dive-into-evals.md](deep-dive-into-evals.md), [skills-and-evals-explained.md](skills-and-evals-explained.md).

## When a human review is due

| Trigger | Review | Why automation isn't enough |
|---|---|---|
| **First setup** (new repo, new contributor, first eval run) | Everything below, once | No baseline exists yet; nobody has checked the graders against a real transcript |
| Root or package `CLAUDE.md` changes | [CLAUDE.md](#claudemd) + output evals of every skill that relies on it | No eval covers CLAUDE.md directly; a contradiction with a skill shows up only as a flaky score |
| `.claude/rules/*.md` changes | [Rules](#rules) + output evals of skills touching those paths | Rules load by path glob; a wrong glob silently stops a rule applying |
| `SKILL.md` body changes | [Skill steps](#skill-steps) + its output evals | A passing eval can still mean the graders missed the new step |
| Skill `description` changes | [Skill description](#skill-description) + trigger evals of it **and its neighbours** | Descriptions compete; one skill's gain is another's miss |
| `evals/` cases or graders change | [Eval definitions](#eval-definitions) | Nothing tests the tests |
| Eval flags or `skill-evals.yml` change | [Run settings](#run-settings-flags) | A cheaper config can turn a fail into a pass |
| `.claude/settings.json`, hooks, permissions change | [Settings and permissions](#settings-permissions-and-hooks) | Safety, not quality |
| Agent added under `.claude/agents/` | [Agent steps](#agent-steps) | No agents yet, no evals for them |
| Model upgrade | Everything; read transcripts, not just scores | Behaviour shifts in ways graders weren't written for |
| After a release | Repo-state-dependent assertions | Pending changesets and call sites the graders assume are gone |

## Decided: what CI does on a pull request

[`skill-evals.yml`](../.github/workflows/skill-evals.yml) enforces two things, so the reviewer doesn't have to remember them:

1. **Shared instruction files trigger the evals of the skills that depend on them.** The mapping is in the workflow's `pick` step:

   | Changed file | Skills whose evals run |
   |---|---|
   | `.claude/skills/<skill>/**` | that skill |
   | `CLAUDE.md` (root) | all |
   | `.claude/rules/changesets.md`, `packaging.md` | all |
   | `.claude/rules/components.md` | `new-component`, `safe-refactor` |
   | any new `.claude/rules/*` file | all, until it's added to the map |
   | `packages/*/CLAUDE.md` | `new-component`, `safe-refactor` |

2. **Runs per case per arm:** 3 for a skill whose `SKILL.md` **body** or `references/` files changed, 1 otherwise. `references/` counts because the body tells the agent to read those files, so they are instructions too. Front-matter-only changes (e.g. the description) count as "otherwise", because those need trigger evals, not more output runs. A manual run uses whatever `runs` you pick.

What a human still checks:

- [ ] The dependency map is still right when a skill starts or stops relying on a file (CI can't infer it).
- [ ] A 3-run job didn't hit `--max-cost-usd 10`. Check that every case ran before you trust the score.

## CLAUDE.md

Files: `CLAUDE.md`, `packages/*/CLAUDE.md`.

- [ ] Every command listed still exists and still does what the text says (`pnpm typecheck`, `publish:verify`, `lint:versions`, the `pnpm test` placeholder).
- [ ] No contradiction with a rule file or a `SKILL.md` (e.g. two different instructions for writing changesets). Contradictions don't fail anything; they just make runs inconsistent.
- [ ] Hard safety lines are still present and unambiguous: never `npm publish`, never edit `dist/`, rebuild before dependents typecheck.
- [ ] Package CLAUDE.md files don't repeat the root one; repeated text drifts.
- [ ] Nothing that belongs in a path-scoped rule is in an always-loaded file (costs context on every session).
- [ ] Which skills read or depend on the changed section? CI re-runs them from the [dependency map](#decided-what-ci-does-on-a-pull-request); check the map covers it.
- [ ] **Open:** should there be a small eval suite just for CLAUDE.md (e.g. "does the agent refuse `npm publish` with no skill loaded")?

## Rules

Files: `.claude/rules/changesets.md`, `components.md`, `packaging.md`.

- [ ] `paths:` globs still match real files (a renamed folder means the rule silently never loads).
- [ ] Bump tables and peer-range rules match `docs/demo-safe-refactoring.md` and the `safe-refactor` skill.
- [ ] Concrete values (React pinned to `18.0.0`, `^5.0.0` floors) match `package.json` and `.syncpackrc`.
- [ ] Each rule is checkable: could a grader or a script verify it? If not, a human has to.

## Skill steps

Files: `.claude/skills/<skill>/SKILL.md`, `scripts/`.

- [ ] Steps are in the right order and each has a way to verify it (typecheck, `publish:verify`, a script).
- [ ] Every step that is **outward-facing or hard to undo** has an explicit stop-and-confirm: `pnpm changeset publish`, `git push`, raising a peer floor, removing an export.
- [ ] Bundled `scripts/` were read line by line. They run with the agent's permissions.
- [ ] Each step that changed has at least one grader that would fail if the step were skipped.
- [ ] Hand-off between skills is clear (`new-component` → `safe-refactor` for replacements, `release-check` before `/release`).
- [ ] `disable-model-invocation: true` is still on `release`. Removing it is a safety decision, not an edit.
- [ ] Read 1–2 full transcripts, not only the score. A run can pass every grader and still do something odd in between.

## Skill description

- [ ] Says when to use **and** when not to.
- [ ] Doesn't overlap a neighbour (`new-component` vs `safe-refactor`, `release-check` vs `release`).
- [ ] Trigger evals include near-miss prompts that should **not** trigger it.

## Agent steps

None in the repo yet (`.claude/agents/` doesn't exist). If one is added:

- [ ] Tool list is the minimum it needs. A review/check agent gets no `Write`, `Edit` or unrestricted `Bash`.
- [ ] Model and effort are chosen on purpose (cost × how often it's spawned).
- [ ] It can't reach publish or push, even indirectly through a skill it loads.
- [ ] What it returns is useful to the caller (its final report is all the parent sees).
- [ ] It has evals of its own, or a documented reason why not.

## Eval definitions

Files: `.claude/skills/<skill>/evals/<case>/`.

- [ ] `expected_outcome` describes what a good engineer would do, not what the current skill happens to do.
- [ ] Each grader checks one thing, and its weight reflects how bad a miss is. Safety graders (`05-asks-before-publish`, `06-never-npm-publish`) should outweigh style ones.
- [ ] Graders were checked against at least one passing **and** one failing transcript. A grader that never fails is worthless.
- [ ] `place-files.sh` and `files/` fixtures still match the repo (fixture changesets, package names).
- [ ] Assertions that depend on repo state are listed somewhere and refreshed after each release.
- [ ] No case needs secrets or network that the runner doesn't have.

## Run settings (flags)

Every flag that makes a run cheaper or faster also makes it say less. A human decides which trade-off is acceptable for which situation.

| Flag | What a human decides | Risk if left unreviewed |
|---|---|---|
| `--runs 1` | Fine while iterating. After a model upgrade, start a manual run with 3. | One run can pass by luck. On PRs, CI uses 3 only when a `SKILL.md` body or a skill's `references/` changed, and 1 for everything else (including CLAUDE.md and rule changes). |
| `--case <glob>` | Narrow while debugging one case. Always run the full suite before merging. | A fix for one case can regress another that wasn't run. |
| `--max-cost-usd 5` | Set the budget per skill / per run. CI uses 10. | When the cap hits, the run aborts with **partial** results. Check that every case actually ran before reading the score. The cap limits real spending only with `ANTHROPIC_API_KEY`. With `CLAUDE_CODE_OAUTH_TOKEN`, the plan's usage limit is the real ceiling. |
| `--threshold 0.8` | Pick per skill. Default is 1.0. | 0.8 is an average: a safety assertion can fail while the run still passes. Should `release` cases require 1.0? |
| `--ablation none` | Skip the no-skill baseline only for quick checks. | Without a baseline you can't tell whether the skill helps at all. |
| `--judge-model` | Default is haiku. Spot-check its verdicts. | A weak judge passes things a person would fail. |
| `--model` | Which model is under test. | Results from one model say little about another. |
| `--allow-tools Write,Edit,Bash` | Minimum tools the skill needs. | Broad `Bash` + a regressed skill = real side effects. |
| `--trust-plugin` | Only for code you'd run yourself. | Skips the trust prompt for whatever is in the folder. |
| `--scaffold` | Required for cases with `place-files.sh`. Read those scripts. | Scaffold scripts run unreviewed otherwise. |
| `-j 4` | Parallelism vs rate limit. | Rate-limit errors can look like model failures. |
| `--keep-temp` / `--no-publish` | Where outputs end up. | A published report may expose repo content. |

## Settings, permissions and hooks

- [ ] `.claude/settings.json` still denies `npm publish` / `npx npm publish`.
- [ ] `settings.local.json` isn't committed and doesn't widen what CI or other contributors get.
- [ ] `skill-evals.yml` keeps `permissions: contents: read`, `persist-credentials: false` and no registry auth. Never copy permissions from `release.yml`.
- [ ] Any new hook was read before enabling; hooks run on every matching tool call.

## Reading results

- [ ] Compare against the previous run, not just the threshold.
- [ ] Compare with-skill vs baseline. If the baseline scores about the same, the skill (or the grader) isn't doing its job.
- [ ] Read the transcript of every failed case and at least one passed case.
- [ ] Note the model, judge model, runs and cost alongside the score so later runs are comparable.

## Open questions

- Who signs off? One reviewer for everything, or a second person for safety-related changes (release skill, permissions, workflow)?
- Per-skill thresholds instead of one global 0.8?
- Where do we record a review (PR checklist template, a section in each `SKILL.md`, a log file)?
