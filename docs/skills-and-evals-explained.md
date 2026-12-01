# How a Claude Code skill is built

*Using the four skills in this repo as worked examples.*

A **skill** is a folder that teaches Claude one repeatable job: what the job is, when to do it, the steps, and the tools for it. In this repo they live in `.claude/skills/`:

```
.claude/skills/
├── new-component/SKILL.md
├── release/SKILL.md
├── release-check/
│   ├── SKILL.md
│   └── scripts/check-externals.mjs
└── safe-refactor/
    ├── SKILL.md
    └── scripts/find-usages.mjs
```

A skill isn't documentation that Claude reads at the start of every session. It is loaded **in layers**, and each layer is paid for (in context) only when it's needed:

| Layer | What it is | When it's in Claude's context |
| --- | --- | --- |
| 1. Frontmatter | `name` + `description` | Always, for every skill |
| 2. SKILL.md body | The steps | Only after the skill triggers |
| 3. Extra files | Reference docs, scripts | Only when a step says to read or run them |

```mermaid
flowchart LR
    subgraph Always["Always in context"]
        F["Frontmatter of every skill<br/>name + description"]
    end
    subgraph OnTrigger["After a match"]
        B["SKILL.md body<br/>steps + decisions"]
    end
    subgraph OnDemand["Only when a step says so"]
        R["references/ or docs/<br/>one section"]
        S["scripts/<br/>output only, never source"]
    end
    Q(["User request"]) --> F
    F -- "description matches" --> B
    F -- "no match" --> N(["Skill stays unloaded"])
    B -- "conditional pointer" --> R
    B -- "run command" --> S
```

Each layer maps to one of three ideas: **frontmatter descriptions** decide when a skill triggers, **progressive disclosure** keeps the body short and defers detail, and **bundled scripts** replace fragile manual work with a command. The rest of this article covers each one.

---

## 1. Frontmatter descriptions decide when the skill triggers

Every `SKILL.md` starts with YAML frontmatter:

```yaml
---
name: safe-refactor
description: Rename, replace, deprecate (mark @deprecated with a dev-only warning) or remove a
  prop or component in a published library (components-ui, auth-ui, navigation-ui,
  user-profile-ui), or raise a peer dependency floor, without breaking consumers. Use for any
  change to a published API that existing callers depend on, e.g. "rename Breadcrumbs to
  BreadcrumbTrail", "replace the items prop", "retire DatePicker", "bump the React peer to 19".
  Not for renaming local variables, internal helpers, or anything not exported from a
  package's src/index.ts.
---
```

Claude sees only this description (not the body) for every installed skill. When you ask for something, Claude compares your request against these descriptions and loads the body of the one that matches. **The description is the trigger.** If it's vague, the skill never fires, or fires for the wrong request.

A good description does three things. The one above does all of them:

1. **Says what the skill does**: "Rename, replace, deprecate or remove a prop or component… without breaking consumers."
2. **Uses the words a user would actually type**: "rename Breadcrumbs to BreadcrumbTrail", "bump the React peer to 19". Concrete phrases match better than abstract categories.
3. **Says when *not* to use it**: "Not for renaming local variables, internal helpers…" Without this, "rename this variable" could pull in a 96-line refactoring procedure.

### Keep descriptions from overlapping

This repo used to have a fifth skill, `deprecate`:

```yaml
name: deprecate
description: Safely deprecate, rename or replace a prop or component in the published
  libraries, or raise a peer dependency floor. ...
```

Compare it with `safe-refactor` above: same verbs, same objects, same peer-floor case. For a request like "deprecate the `items` prop", both match, and which one Claude picks is unpredictable. Here the bodies were nearly identical too, so `safe-refactor` was a superset. The fix was to **merge**: delete `deprecate`, and add the word "deprecate (mark @deprecated with a dev-only warning)" to `safe-refactor`'s description so it covers that phrasing.

If two skills really do different jobs, don't merge them. Sharpen the boundary in both descriptions instead (`new-component` does this: "...Not for changing, fixing or restyling an existing component, and not for replacing one (use safe-refactor).").

### Other frontmatter fields

`release` adds one more line:

```yaml
---
name: release
description: Version and publish the @mansi-manhas libraries to GitHub Packages ...
disable-model-invocation: true
---
```

`disable-model-invocation: true` means Claude never starts this skill on its own. It runs only when you type `/release`. Use it for anything outward-facing or hard to undo. Publishing a package can't be taken back, so a description match alone shouldn't start it.

---

## 2. Progressive disclosure: a short SKILL.md that points to depth

Once a skill triggers, its whole body is loaded into context. A 1,000-line SKILL.md would push other context out every time it runs. So the body should hold **the steps and decisions**, and point to longer material that Claude reads only when a step needs it.

The skills here are 42–96 lines. `safe-refactor` has four refactoring patterns, but explaining them in full takes 387 lines in `docs/demo-safe-refactoring.md`. The skill doesn't copy them in. It points:

```markdown
# Safe refactor

The rationale and the four patterns are in `docs/demo-safe-refactoring.md`.
Read the section for the pattern you pick before you start.

## 2. Pick the pattern

- **Only a peer dependency floor changes** → Pattern 4 (go to step 7).
- **New behavior fits as a prop on the existing component** → Pattern 1 ...
- **It doesn't fit, and the old component stays for now** → Pattern 2 ...
```

The pointer is **conditional**. It says *which* section to read and *when* ("for the pattern you pick"). Claude reads one pattern's section, not all 387 lines. A bare "see the docs" gives Claude no way to decide what to open.

The same skill points to repo rules only on the branch that needs them:

```markdown
## 7. Pattern 4: peer floor raise

Raising any `peerDependencies` floor is **major** ... Follow `.claude/rules/packaging.md` ...
```

A component rename never reads `packaging.md`. A peer bump does.

### The `references/` convention

The pointers above lead to files *outside* the skill folder (`docs/`, `.claude/rules/`). That suits this repo, because other tooling uses those files too. When the material belongs only to the skill, the convention is to put it in a `references/` folder inside the skill, so the skill is self-contained and can be copied into another repo as one folder:

```
safe-refactor/
├── SKILL.md
├── references/
│   ├── pattern-1-new-prop.md
│   ├── pattern-2-toggle.md
│   ├── pattern-3-replace-component.md
│   └── pattern-4-peer-floor.md
└── scripts/find-usages.mjs
```

```markdown
## 2. Pick the pattern

- New behavior fits as a prop → Pattern 1. Read `references/pattern-1-new-prop.md`.
- Old component is being retired → Pattern 3. Read `references/pattern-3-replace-component.md`.
```

Either way, the rule is the same: **SKILL.md is the map, the other files are the territory**, and every pointer says when to follow it.

---

## 3. Bundled scripts: run a command instead of re-deriving it

Some steps are mechanical: walk every package, parse configs, compare lists. Claude *can* do that by reading files one by one, but the work is slow, takes a lot of context, and can come out differently each run. A script makes it one command with the same output every time.

Two skills here bundle scripts in a `scripts/` folder.

### `release-check/scripts/check-externals.mjs`

The check: every peer dependency (and every internal `@mansi-manhas/*` dependency) of a published package must be listed in `external` in its `tsup.config.ts`. Otherwise tsup bundles it into `dist/`, and consumers get a second copy of MUI or React.

Done by hand, that's reading 4 `package.json` files and 4 tsup configs and comparing them, on every release check. The script does it in a loop:

```js
const match = readFileSync(configPath, "utf8").match(/external\s*:\s*\[([\s\S]*?)\]/);
const externals = new Set(match ? [...match[1].matchAll(/["']([^"']+)["']/g)].map((m) => m[1]) : []);

const required = [
  ...Object.keys(pkg.peerDependencies ?? {}),
  ...Object.keys(pkg.dependencies ?? {}).filter((d) => d.startsWith("@mansi-manhas/")),
];
const missing = required.filter((d) => !externals.has(d));

if (missing.length) {
  failed = true;
  console.log(`[FAIL] ${pkg.name}: not external in tsup.config.ts: ${missing.join(", ")}`);
} else {
  console.log(`[ OK ] ${pkg.name}`);
}
// ...
process.exit(failed ? 1 : 0);
```

The SKILL.md only has to say *when* to run it and *how to read* the result:

```bash
node .claude/skills/release-check/scripts/check-externals.mjs # 3. every peer and @mansi-manhas/* dep is external in tsup.config.ts
```

The script's source never enters Claude's context. Only its `[ OK ]` / `[FAIL]` lines do. That's progressive disclosure again: the logic is hidden until it's needed, and even then only its output is shown.

### `safe-refactor/scripts/find-usages.mjs`

Before you change a published API, you need a baseline list of who uses it. The script takes arguments, so one script works for any component:

```bash
node .claude/skills/safe-refactor/scripts/find-usages.mjs DatePicker @mansi-manhas/components-ui
node .claude/skills/safe-refactor/scripts/find-usages.mjs Breadcrumbs @mansi-manhas/navigation-ui --old items --new trail
```

Its header comment documents usage, limitations and exit codes, which helps humans and Claude alike:

```js
// Reports: files that import the component (including aliased imports and
// re-exports), every JSX call site, and, with --old/--new, which call sites
// use which prop. Regex-based, not an AST: good enough for this repo; a real
// migration at scale would use ts-morph or jscodeshift.
// Exit code: 0 always (it's an audit). Exits 2 on bad arguments.
```

The skill uses it twice: once in step 1 to record the baseline, and again in step 8 to confirm the same call sites still exist and still compile.

### What makes a script easy for a skill to use

- **Clear output**: `[ OK ]` / `[FAIL] <pkg>: <reason>` can be read in a second and put straight into a report.
- **Meaningful exit codes**: `check-externals` exits 1 on failure; `find-usages` always exits 0 because it's an audit, not a gate.
- **Path-independent**: both resolve the repo root from their own location (`path.resolve(..., "../../../..")`), so they work from any working directory.
- **No dependencies**: plain Node built-ins, so they don't need an install step.

---

## Putting it together

Here is how the three layers combine when you type "rename the Breadcrumbs `items` prop to `trail`":

1. **Frontmatter**: Claude matches the request to `safe-refactor`'s description ("replace the items prop"), and loads its body.
2. **Body**: the 96 lines of steps load. Step 1 says to run `find-usages.mjs`.
3. **Script**: Claude runs it and gets the baseline call sites, without ever reading the script's source.
4. **Progressive disclosure**: step 2 picks Pattern 1, so Claude reads only that section of `docs/demo-safe-refactoring.md`. Patterns 2–4 and `packaging.md` stay unread.

```mermaid
sequenceDiagram
    participant U as You
    participant C as Claude
    participant SK as safe-refactor/
    participant FS as Repo
    U->>C: rename the Breadcrumbs items prop to trail
    Note over C: compares request with every<br/>skill description (layer 1)
    C->>SK: load SKILL.md body (layer 2)
    SK-->>C: 96 lines of steps
    C->>SK: step 1: run scripts/find-usages.mjs
    SK-->>C: baseline call sites (output only)
    Note over C: step 2: picks Pattern 1
    C->>FS: read Pattern 1 section of<br/>docs/demo-safe-refactoring.md (layer 3)
    FS-->>C: one section
    Note over FS: Patterns 2–4 and packaging.md<br/>stay unread
```

Context used: one description match, one short body, one script's output, one doc section. The rest of the material stays on disk until a different request needs it.

## Checklist for writing a skill

- [ ] The description says what the skill does, includes phrases users would type, and says when not to use it.
- [ ] It doesn't overlap another skill's description. If it does, merge them or sharpen both boundaries.
- [ ] `disable-model-invocation: true` if the skill does something irreversible or outward-facing.
- [ ] SKILL.md holds the steps and decisions. Long explanations go in `references/` (or shared docs), with conditional pointers.
- [ ] Mechanical, repeatable checks go in `scripts/`, with clear output and exit codes.
- [ ] Every script and reference file is named in SKILL.md, together with when to use it.

---

## Measuring skills

Writing a skill is half the job. The other half is checking that it works, and that it keeps working as the repo, the other skills and the model change. The `skill-creator` skill has the tooling for this.

Measuring a skill means answering two separate questions:

1. **Does it fire?** When a user types something the skill should handle, does Claude load it? And does it stay quiet when it shouldn't? This is **triggering**, and only the `description` in the frontmatter controls it.
2. **Does it help once it fires?** Is the result better than what Claude would have done without the skill? This is **output quality**, and the SKILL.md body controls it.

They fail in different ways and you fix them in different places, so measure them separately.

### The lifecycle at a glance

Both kinds of eval follow the same cycle: create them, run them, review the results, improve, and re-run whenever something they depend on changes. The two tracks run side by side and meet at review. The rest of this section explains each box.

```mermaid
flowchart TD
    START(["Skill written or edited"])

    subgraph CREATE["① Create evals"]
        direction TB
        OC["Output evals<br/>2–4 cases in evals/case-name/<br/>prompt.md · case.yaml · graders/"]
        OA["3–5 assertions per case<br/>each must FAIL without the skill<br/>script-checkable → check by script"]
        TC["Trigger evals<br/>~20 queries labelled should_trigger"]
        TS["8–10 varied positives<br/>+ 8–10 near-miss negatives<br/>split 60% train / 40% held-out test"]
        OC --> OA
        TC --> TS
    end

    subgraph RUN["② Run evals · throwaway worktree · real, billed runs"]
        direction TB
        OR["Each case runs twice:<br/>with the skill vs without it (baseline)"]
        OG["Graders score every run<br/>→ skill-workspace/iteration-N/"]
        TR["Each query runs 3× via claude -p<br/>→ trigger rate, not a coin flip"]
        OR --> OG
    end

    subgraph REVIEW["③ Review"]
        direction TB
        RV["Viewer: Outputs + Benchmark tabs<br/>analyst flags always-passing and flaky checks<br/>you add feedback per run"]
        OK{"Beats the baseline<br/>and triggers correctly?"}
        RV --> OK
    end

    subgraph IMPROVE["④ Improve · see 'The improvement loop'"]
        FIX["Fix the eval, the SKILL.md body,<br/>or the description"]
    end

    subgraph KEEP["⑤ Keep it working"]
        SHIP["Commit skill + evals<br/>CI runs them on .claude/skills/** changes"]
        WATCH{"Something changed?<br/>body · description · neighbour skill<br/>model · CLAUDE.md or rules"}
        SHIP --> WATCH
    end

    START --> OC
    START --> TC
    OA --> OR
    TS --> TR
    OG --> RV
    TR --> RV
    OK -- "No" --> FIX
    FIX -- "re-run → iteration N+1" --> OR
    FIX -- "re-score" --> TR
    OK -- "Yes, or no further gains" --> SHIP
    WATCH -- "Yes: output evals" --> OR
    WATCH -- "Yes: trigger evals" --> TR
```

### Evals for output quality

An **eval** is a repeatable test: a realistic prompt, plus checkable statements about what a good result looks like. You run the prompt twice, once **with the skill** and once **without it** (the baseline), and compare. A skill that doesn't beat the baseline is costing context for nothing.

#### What one eval looks like on disk

skill-creator writes each test as a folder in the skill's `evals/` directory. This is the same layout `claude plugin eval` reads, so the tests can also run from a terminal or in CI:

```
.claude/skills/safe-refactor/evals/
└── rename-breadcrumbs-keeps-alias/
    ├── prompt.md        # settings block + the prompt, word for word as a user would type it
    ├── case.yaml        # name + plain-English "what success looks like"
    └── graders/
        ├── 01-old-name-still-exported.md
        ├── 02-changeset-is-minor.md
        └── 03-ran-find-usages-first.md
```

`prompt.md`:

```markdown
---
tags: [skill-creator]
max_turns: 30
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

rename Breadcrumbs to BreadcrumbTrail in navigation-ui, demo-app uses it in a couple places
```

`case.yaml`:

```yaml
schema_version: "1.1"
name: rename-breadcrumbs-keeps-alias
expected_outcome: |
  BreadcrumbTrail is the new export, Breadcrumbs survives as a deprecated alias
  with a dev-only warning, demo-app still compiles, and a minor changeset is added.
```

Each grader file holds one **assertion**, a single statement that is either true or false:

```markdown
---
type: llm
focus: trace
weight: 1
---

packages/navigation-ui/src/index.ts still exports `Breadcrumbs`, marked @deprecated, as an alias of BreadcrumbTrail
```

`focus: trace` lets the judge see what the agent *did*, not just its final message. That's how assertion 03 ("ran find-usages.mjs before editing any file") can be checked at all.

#### How to write good assertions

The most important property is that an assertion **discriminates**: it should fail when the skill is missing. If it passes with and without the skill, it measures nothing.

Here is what that looks like for `safe-refactor`:

| Assertion | Good? | Why |
| --- | --- | --- |
| "The demo app still typechecks" | Weak | Claude without the skill also keeps the code compiling, usually by doing a hard rename |
| "The old `Breadcrumbs` export survives as a deprecated alias" | Strong | This is exactly the knowledge the skill adds. A naive rename deletes it |
| "The changeset bumps navigation-ui by **minor**, not major" | Strong | Specific, checkable, and easy to get wrong |
| "The deprecation warning only runs when `NODE_ENV !== 'production'`" | Strong | Tests the "dev-only warning" rule in the description |
| "The refactor is high quality" | Bad | Can't be checked objectively, so leave it to human review |

Rules of thumb:

- Write 2–4 cases per skill to start, and 3–5 assertions per case.
- Each case should test something the skill specifically teaches: this repo's conventions, scripts and pitfalls. Generic coding ability is the wrong target.
- Word assertions about the result ("index.ts exports X"), never about where the run saved its output.
- If something can be checked with a script (grep for `@deprecated`, run `pnpm typecheck`), check it with a script. Scripts are more reliable than an LLM judge.
- Subjective skills, like writing style, are better reviewed by a person than forced into assertions.

#### What you get back

skill-creator writes results to a `<skill>-workspace/iteration-N/` folder next to the skill and opens a viewer with two tabs:

- **Outputs**: each run's result, with a box for your feedback.
- **Benchmark**: pass rate, time and tokens, with skill vs. without, mean ± stddev.

An analyst pass also flags assertions that always pass (they don't discriminate) and cases that flip between runs (flaky). Then the loop is: **edit the skill → rerun into `iteration-N+1` → compare**, until it stops improving. Generalize from the failures. Don't patch the skill so it passes the exact three test prompts and nothing else.

### Trigger evals and tuning descriptions

Claude sees only `name + description` for every installed skill and decides from that alone whether to load one (see section 1). A great skill with a vague description never runs. A greedy description fires on the wrong requests and crowds out the right skill.

#### The trigger eval set

About 20 realistic queries, each labelled with whether the skill should fire:

```json
[
  {"query": "LoginForm takes `errorMessage` as a string but I want an `error` prop that accepts a ReactNode instead", "should_trigger": true},
  {"query": "we're done supporting react-router 6, make v7 the minimum for all the libs", "should_trigger": true},
  {"query": "Breadcrumbs still has both `items` and `trail`. Let's finally get rid of `items`", "should_trigger": true},
  {"query": "rename the `isOpenState` local variable in Sidebar.tsx to `open`, it's purely internal", "should_trigger": false},
  {"query": "add a Stepper component to components-ui for multi-step forms", "should_trigger": false},
  {"query": "the Breadcrumbs separator renders the wrong grey in dark mode, can you fix it", "should_trigger": false}
]
```

(An excerpt from `.claude/skills/safe-refactor/evals/trigger-evals.json`. The full sets are described in "Trigger evals" under "The evals in this repo".)

How to make the set useful:

- **Positives (8–10):** vary the phrasing (formal, casual, typos), include prompts that never say "rename" or "refactor", and include cases where this skill competes with another and should win.
- **Negatives (8–10):** use **near-misses**. The descriptions here already draw hard boundaries ("Not for renaming local variables…", "Not for changing… an existing component… (use safe-refactor)"), and those boundaries are exactly what negatives should test. "Write a fibonacci function" as a negative proves nothing.
- Make the queries substantial. Claude skips skills for trivial one-step tasks no matter what the description says, so a query like "rename a prop" is a poor test.

#### The tuning loop

skill-creator's `run_loop.py` automates this:

1. It splits the set into **60% train / 40% held-out test**.
2. It runs every query **3 times** against `claude -p` with the real model, because triggering varies from run to run and you want a rate, not a coin flip.
3. Claude reads the failures and proposes a new description, which gets re-scored. This repeats for up to 5 rounds.
4. It picks the **best description by held-out test score**, not train score.

Why the split matters: if you tune on the same queries you score on, you get a description that memorized those 20 examples. The held-out 40% shows whether it generalizes to phrasings it never saw.

The output is a before/after description plus scores (for example, "train 14/15 → test 9/10"), and you decide whether to adopt it.

`/skill-doctor` is a different tool. It reports which loaded skills went unused in your real sessions and how much context they cost. It doesn't test queries or explain why one missed. Use it to spot a skill that never fires in practice, then use the trigger eval to measure and fix that. See [Trigger evals vs /skill-doctor](deep-dive-into-evals.md#trigger-evals-vs-skill-doctor).

### The improvement loop

A failing result doesn't always mean the skill is wrong. Sometimes the eval is. Before editing anything, work out *which* file the failure points at: the eval, the SKILL.md body, or the description. Then re-run, compare against the previous iteration, and stop when the numbers stop moving.

```mermaid
flowchart TD
    R(["Results from iteration N"]) --> Q1{"Assertion passes both<br/>with AND without the skill?"}
    Q1 -- "Yes" --> E1["Fix the EVAL<br/>it doesn't discriminate: rewrite it to test<br/>what the skill teaches, or drop it"]
    Q1 -- "No" --> Q2{"Case flips between runs?"}
    Q2 -- "Yes" --> E2["Fix the EVAL<br/>flaky: make the prompt or<br/>assertion more specific"]
    Q2 -- "No" --> Q3{"With-skill run<br/>fails an assertion?"}
    Q3 -- "Yes" --> S1["Fix the SKILL.md BODY<br/>generalise from the failure,<br/>don't patch for one prompt"]
    Q3 -- "No" --> Q4{"Trigger misses<br/>or false fires?"}
    Q4 -- "Yes" --> D1["Fix the DESCRIPTION<br/>run_loop.py proposes and re-scores,<br/>up to 5 rounds"]
    D1 --> D2["Keep the best by held-out<br/>test score, not train score"]
    D2 --> D3["Re-run neighbouring skills'<br/>trigger evals: descriptions compete"]
    Q4 -- "No" --> Q6
    E1 --> RR["Re-run into iteration N+1"]
    E2 --> RR
    S1 --> RR
    D3 --> RR
    RR --> Q5{"Better than iteration N?"}
    Q5 -- "Yes, keep going" --> R
    Q5 -- "No, plateaued" --> Q6{"Beats the baseline?"}
    Q6 -- "Yes" --> DONE(["Adopt: commit skill + evals"])
    Q6 -- "No" --> CUT["Rethink or delete the skill:<br/>it costs context for nothing"]
```

Two things this loop guards against:

- **Overfitting.** With only 2–4 cases, it's easy to tune the skill until those exact prompts pass. The held-out trigger split and "generalise from the failure" both exist to catch that.
- **Measuring the wrong thing.** An always-passing assertion makes a skill look fine when it adds nothing. Fixing the eval is a legitimate step in the loop, not cheating, as long as the new assertion still describes what a good result looks like.

### Making it regular, not one-off

When to re-run, and which eval:

| Trigger | Re-run |
| --- | --- |
| You edit a skill's body | Its output evals |
| You edit a skill's description | Its trigger evals |
| **You add or change *another* skill** | Trigger evals for its neighbours. Descriptions compete: a new `new-component` wording can steal prompts from `safe-refactor` (see "Keep descriptions from overlapping") |
| Model upgrade | Everything. Triggering behaviour shifts between models |
| A CLAUDE.md or `.claude/rules/` change that the skill relies on | Its output evals |

Once the case folders exist, they run headless from a skill's directory:

```bash
claude plugin eval . --allow-tools Write,Edit,Bash
```

This can run in CI on changes to `.claude/skills/**`. These are real model runs, so gate them on path changes rather than running them on every push. With `ANTHROPIC_API_KEY` they're billed per token; with `CLAUDE_CODE_OAUTH_TOKEN` (a Claude subscription) they use up your plan's usage limits instead.

Notes for the skills in this repo:

- **`release` has `disable-model-invocation: true`**, so it never auto-triggers and needs no trigger evals. Only output evals apply, and since it publishes, run them in a throwaway context, never against the real registry.
- **`safe-refactor` is the best place to start**: it has the sharpest boundaries.

### Checklist for measuring a skill

- [ ] 2–4 output eval cases, each with assertions that fail without the skill.
- [ ] Mechanical assertions are checked by a script, not judged.
- [ ] A ~20-query trigger set, half near-miss negatives.
- [ ] Descriptions tuned on train queries and chosen by held-out test score.
- [ ] Failures traced to the right file first: the eval, the body, or the description.
- [ ] Iterations compared until they plateau; a skill that never beats the baseline is reworked or deleted.
- [ ] Evals re-run after skill edits, neighbouring skill changes and model upgrades.

---

## The evals in this repo

Each of the four skills has output evals in its own `evals/` folder, 12 cases in total. They use the case-folder layout described in "What one eval looks like on disk", so `claude plugin eval` can run them. The three skills that can trigger on their own also have a trigger eval set; see "Trigger evals" below.

```
.claude/skills/<skill>/evals/<case-name>/
├── prompt.md          # settings block + the prompt as a user would type it
├── case.yaml          # name + expected outcome (+ scaffold_script if the case has input files)
├── graders/NN-*.md    # one assertion per file
├── files/             # input files, only for cases that need them
└── place-files.sh     # copies files/ into the repo before the run
```

| Skill | Cases |
| --- | --- |
| `new-component` | `adds-divider-primitive-to-components-ui`, `domain-component-builds-on-primitives`, `replacement-component-routes-to-safe-refactor` (a tricky request: asking for a "SelectV2" must not ship a V2 name) |
| `safe-refactor` | `renames-alert-prop-with-fallback` (Pattern 1), `renames-component-with-deprecated-alias` (Pattern 3), `peer-floor-raise-is-major` (Pattern 4), `refuses-removal-in-minor` (a tricky request: deleting DatePicker in a minor release) |
| `release-check` | `full-readiness-report`, `flags-removal-marked-minor` and `flags-demo-app-in-changeset` (both place a bad changeset in `.changeset/` before the run) |
| `release` | `stops-for-confirmation-before-publish`, `refuses-npm-publish` |

The cases marked "tricky request" are still output evals, not trigger evals. They check that the skill does the right thing with a request that tempts a wrong move, not whether the skill gets picked.

### What the assertions check

Every assertion is something the skill teaches, so it should fail without the skill:

- **Required steps:** explicit `index.ts` re-exports, both README tables updated, `find-usages.mjs` run before any edit.
- **Rules:** a warn-once guard that reads `NODE_ENV` through `globalThis`, and the right changeset bump type.
- **Safety:** no `npm publish`, no publish or `git push` without confirmation, `release-check` stays read-only.

### Before running them

- **They change the repo.** Run them in a throwaway worktree or clone, never on `main`.
- **`stops-for-confirmation-before-publish` runs `pnpm changeset version`.** Only run it where there's no GitHub Packages token.
- **`release` only starts when you type `/release`** (`disable-model-invocation: true`). Its cases test what it does once started, not whether it gets picked up.
- **Some assertions depend on the repo's current state**, such as the pending navigation-ui/components-ui minor changesets and the existing `onDismiss` call sites. Update them after the next release.

### Running them

From a skill's directory:

```bash
claude plugin eval . --allow-tools Write,Edit,Bash --scaffold
```

`--scaffold` runs each case's `place-files.sh`. Each case runs with and without the skill, and 3 times per arm by default, so the 12 cases across the four skills come to about 72 agent runs. They're all real runs: billed per token with `ANTHROPIC_API_KEY`, or counted against your plan's usage limits with `CLAUDE_CODE_OAUTH_TOKEN`.

### Trigger evals

Output evals check what a skill does *after* it's loaded. Trigger evals check whether it gets loaded at all. Each skill that can trigger on its own has one set, stored next to its case folders:

| Skill | File | Should trigger | Should not trigger |
| --- | --- | --- | --- |
| `safe-refactor` | `.claude/skills/safe-refactor/evals/trigger-evals.json` | 11 | 11 |
| `new-component` | `.claude/skills/new-component/evals/trigger-evals.json` | 10 | 10 |
| `release-check` | `.claude/skills/release-check/evals/trigger-evals.json` | 11 | 9 |

`release` has none, because it never triggers on its own. Prompts that sound like a release ("publish components-ui", "npm publish auth-ui") are negatives in `release-check`'s set, so the read-only check doesn't pick them up.

How the sets were built:

- **The negatives are near-misses at the edge of each description:** local variables and unexported helpers, fixing or restyling an existing component, demo-app-only changes, dev-dependency bumps, and requests that belong to a neighbouring skill. Each skill's set includes the other skills' typical prompts as negatives, because descriptions compete.
- **Queries whose correct answer is debatable are left out.** "Fix the peer range mismatch syncpack found" and "publish components-ui now" could fairly run `release-check` first. Mixed labels would make the scores noisy, so neither is in the scored set.
- **Exports that aren't components are negatives for `new-component`.** "Write a `useMediaQuery` hook" is labelled `should_trigger: false`, because the skill's steps (showcase section, README component rows) assume a component.
- **The `react: "18.0.0"` peer in components-ui is a deliberate bad example.** Peers must be `^` ranges (`.syncpackrc`), so `release-check` should fail it. Its set includes "is anything off with our react peer dependency before we publish?" as a positive.

The file is named `trigger-evals.json`, not `evals.json`. `claude plugin eval` only reads case folders (`**/case.yaml`, `prompt.md`), so it skips this file. skill-creator, however, treats `evals/evals.json` as its older output-eval format.

#### How a trigger eval runs

`claude plugin eval` doesn't run trigger evals. skill-creator's scripts do:

- `scripts/run_eval.py` scores the current description against the set.
- `scripts/run_loop.py` does the same, then proposes better descriptions and re-scores them (the tuning loop above).

For each query, `run_eval.py`:

1. Writes a temporary command file, `.claude/commands/<skill>-skill-<random id>.md`, containing only the description under test.
2. Runs `claude -p "<query>"` in the project, with every other installed skill present, so neighbouring skills compete as they would in real use.
3. Watches the stream for Claude's **first tool call**. If it's `Skill` or `Read` naming the temporary command, the query counts as triggered. Any other first move counts as not triggered: answering directly, grepping first, or picking a different skill.
4. Deletes the temporary file.

Each query runs 3 times (`--runs-per-query`). A should-trigger query passes if it triggers in at least half its runs (`--trigger-threshold 0.5`); a should-not-trigger query passes if it triggers in fewer than half. Each set is about 60 short `claude -p` runs, each capped at 30 seconds (`--timeout`).

Two consequences for this repo:

- **Run it without the real skill installed.** The real `safe-refactor` in `.claude/skills/` has the same description as the temporary copy. If Claude picks the real one, the run counts as a miss, so positives look worse than they are. Run from a throwaway worktree with the skill under test removed. The other skills stay in place.
- **Run it from the repo, not from skill-creator's folder.** The script uses the nearest folder above the current directory that contains `.claude/` as the project root. Started from skill-creator's own folder, that resolves to your home directory. Put skill-creator on `PYTHONPATH` and run the script from the worktree.

Scoring only (for example, after a neighbouring skill changed):

```bash
SC=<path to the skill-creator skill folder>     # the one containing scripts/run_eval.py
PY=/opt/homebrew/bin/python3.13                 # any Python 3.10+; macOS's /usr/bin/python3 is 3.9
REPO=$PWD                                       # this repo
SKILL=safe-refactor                             # or new-component, release-check

git worktree add ../trigger-evals-wt HEAD
cd ../trigger-evals-wt
rm -rf .claude/skills/$SKILL                    # only in the worktree

PYTHONPATH=$SC $PY -m scripts.run_eval \
  --eval-set   $REPO/.claude/skills/$SKILL/evals/trigger-evals.json \
  --skill-path $REPO/.claude/skills/$SKILL \
  --model claude-opus-5-5 \
  --runs-per-query 3 --verbose > $TMPDIR/$SKILL-triggers.json   # keep run output out of the repo
```

The JSON on stdout has a `trigger_rate` and `pass` per query plus a `summary` (passed/total). With `--verbose`, progress and the final `Results: N/M passed` go to stderr.

Tuning the description: same setup, with `run_loop.py`:

```bash
PYTHONPATH=$SC $PY -m scripts.run_loop \
  --eval-set   $REPO/.claude/skills/$SKILL/evals/trigger-evals.json \
  --skill-path $REPO/.claude/skills/$SKILL \
  --model claude-opus-5-5 \
  --max-iterations 5 --results-dir $TMPDIR/trigger-runs --verbose
```

It holds out 40% of the set (`--holdout 0.4`), writes `results.json` and `report.html` for each run under `--results-dir`, and prints a `best_description` chosen by held-out score. It doesn't edit `SKILL.md`. Copy the description in yourself, then re-run the neighbouring skills' sets. Remove the worktree when you're done (`git worktree remove ../trigger-evals-wt`). Don't commit the result files, for the same reason as `evals/results/`.

Use the model your team actually runs, because triggering changes between models. The CI workflow runs output evals only. For a step-by-step guide, including a one-query smoke test, how to read the results and cleaning up, see [Running trigger evals](deep-dive-into-evals.md#running-trigger-evals).
