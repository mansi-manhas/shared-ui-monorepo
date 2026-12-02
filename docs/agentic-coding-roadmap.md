# Agentic Coding Roadmap: shared-ui-monorepo

*Written November 2026. Each item uses this repo as the practice ground.*

## Where the repo stands

This is a pnpm monorepo with four published React 18 UI packages (`auth-ui`, `components-ui`, `navigation-ui`, `user-profile-ui`) and a Vite `demo-app`. It builds with **tsup**, versions with **changesets**, and publishes to **GitHub Packages**.

Gaps that make it a good place to practice:

[x] No `CLAUDE.md` and no `.claude/` configuration
[x] No tests (`pnpm test` just exits with an error) and no lint
[ ] The release workflow is turned off (`.github/workflows/release.yml.txt`)
[x] Real refactoring scripts already exist (`scripts/find-breadcrumbs-usage.mjs`, `scripts/demo-legacy-consumer.mjs`)

### How the pieces build on each other

```mermaid
flowchart TD
    C["1. Context<br/>CLAUDE.md · rules · memory"] --> S["2. Skills<br/>reusable workflows"]
    C --> H["4. Hooks<br/>enforced guardrails"]
    C --> P["5. Permissions<br/>modes · sandbox · approvals"]
    S --> A["3. Subagents<br/>delegation · parallel work"]
    S --> M["6. MCP<br/>external tools + ui-registry"]
    A --> PL["7. Plugin<br/>bundles skills, agents, hooks, MCP"]
    H --> PL
    M --> PL
    P --> AU["8. Automation<br/>headless · CI · scheduled"]
    PL --> AU
    AU --> SDK["9. Agent SDK<br/>build your own agent"]
    T["18. Testing your agent setup"] -. "checks every layer" .-> S
    T -.-> A
    T -.-> H
    T -.-> M
    T -.-> PL
```

---

## 1. Context engineering (the foundation)

How Claude learns your repo. Most of the quality you get comes from here.

- [x] **Write a root `CLAUDE.md` yourself**, then compare it with what `/init` generates. Cover:
  - pnpm only
  - `pnpm -r build` runs before `typecheck`
  - React 18 is a peer dependency
  - every package change needs a changeset
  - never edit `dist/` or `CHANGELOG.md` by hand
  - publishing goes to GitHub Packages
- [x] **Add a `CLAUDE.md` per package**, e.g. `packages/demo-app/CLAUDE.md` saying "this app consumes the packages; it is never published". Learn how nested files load lazily.
- [x] **Use path-scoped rules in `.claude/rules/`**, e.g. `components.md` scoped to `packages/*/src/components/**` covering prop naming, a11y, and no default exports. This teaches you when a rule beats putting everything in CLAUDE.md.
- [x] **Use memory on purpose.** Learn how auto-memory differs from CLAUDE.md (personal vs. team-shared, in git vs. not). Prune it often.
- [x] Use `/memory` to open project level memory files in your system. Prune it every two weeks or so. 
- [x] **Practice keeping context small.**
    - [x] Use `/context` to see what's loaded.
    - [x] Move a bloated CLAUDE.md into skills.
    - [x] Use `/compact` and `/clear` at the right moments.
- [x] **Exercise:** run the same task ("add a `size` prop to Button across packages") with and without your CLAUDE.md, then compare the diffs.

## 2. Skills (reusable workflows)

- [x] **`new-component`**: scaffolds a component, its export in `index.ts`, a demo-app page, a changeset, and a README entry.
- [x] **`safe-refactor`**: turns `docs/demo-safe-refactoring.md` and `scripts/find-breadcrumbs-usage.mjs` into a skill that:
  1. finds all consumers
  2. keeps a deprecated alias
  3. adds a minor changeset
  4. checks the result with `scripts/demo-legacy-consumer.mjs`
- [x] **`release-check`**: wraps `syncpack lint`, `pnpm publish:verify`, and `changeset status`.
- [x] **Learn how a skill is built:**
  - frontmatter descriptions, which decide when the skill triggers
  - progressive disclosure through `references/` files
  - bundled scripts
- [x] **Measure your skills.**
  - Use the `skill-creator` skill to write evals and tune trigger descriptions.
  - Use `/skill-doctor` to see which loaded skills go unused and what they cost in context, then use trigger evals to find out why.

## 3. Subagents (delegation and parallel work)

Define them in `.claude/agents/`.

- [x] **`api-compat-reviewer`**: read-only tools. It diffs the exported types of each package against the last release and flags breaking changes. Good for learning tool restriction.
- [x] **`a11y-auditor`**: reviews components for ARIA and keyboard handling.
- [x] **`test-writer`**: writes Vitest and Testing Library tests, one package at a time.
- [x] **Learn when a subagent helps and when it hurts.**
  - It helps with isolated context and parallel fan-out.
  - It hurts because it starts cold and costs more.
  - Also learn the `model` and `tools` frontmatter, forks vs. fresh agents, and `isolation: worktree` for parallel edits.
- [x] **Exercise:** have three subagents add tests to three packages in parallel worktrees, then merge.

## 4. Hooks (deterministic guardrails)

Skills and CLAUDE.md are suggestions. Hooks are enforced. Configure them with the `update-config` skill. (done)

| Hook | What it does |
|---|---|
| **PostToolUse** on Edit/Write in `packages/*/src` | Runs `tsc --noEmit` for that package and feeds the errors back |
| **PreToolUse** | Blocks edits to `dist/**` and `CHANGELOG.md`, and blocks reading `.env` |
| **Stop** | If `packages/*/src` changed and there's no new `.changeset/*.md`, tells Claude to add one |
| **SessionStart** | Prints `git status` and pending changesets |

```mermaid
sequenceDiagram
    participant U as You
    participant C as Claude
    participant H as Hooks
    participant R as Repo
    H->>C: SessionStart: git status + pending changesets
    U->>C: task
    C->>H: PreToolUse (Edit dist/** or Read .env)
    H-->>C: exit 2: blocked, with reason
    C->>H: PreToolUse (Edit packages/x/src/Foo.tsx)
    H-->>C: allowed
    C->>R: edit file
    R->>H: PostToolUse
    H-->>C: tsc --noEmit errors for that package
    C->>R: fix errors
    C->>H: Stop
    H-->>C: src changed, no .changeset/*.md: add one
    C->>R: pnpm changeset
    C->>H: Stop
    H-->>U: done
```

## 5. Permissions, safety and modes

- [x] Learn **plan mode, auto mode, and the sandbox** (`/sandbox`).
- [x] Set allow/deny rules in `.claude/settings.json`.
- [ ] Run `/fewer-permission-prompts` to build an allowlist from your real usage.
- [ ] Set up **Claude Approvals** (`.claude/approvals.yml`): policy for which PRs need a human review, e.g. anything touching `publishConfig` or the release workflow.
- [ ] Know what never goes to an agent, like `.env` and PATs. The PAT issue in `docs/pending.md` is a real example.

## 6. MCP (using and building)

### Use existing servers

- [ ] **GitHub MCP**: issues, PRs, and package versions.
- [ ] **Playwright or Chrome**: Claude opens the demo app (`pnpm dev:demo`) and checks components visually. See also `/run`.
- [ ] **Figma MCP**: design to component, with tokens.
- [ ] **Context7 or a docs MCP**: current docs for React, tsup, and changesets.

### Build your own (this is where you learn the most)

- [ ] **`ui-registry` MCP server** in TypeScript with the MCP SDK.
  - Tools: `list_components`, `get_component_props` (parsed from the `.d.ts` in `dist`), and `find_usages`.
  - Resources: each package's README.
  - Any agent, or a consuming app's agent, can then ask "what props does `Breadcrumbs` take?"
- [ ] **Learn:**
  - transports (stdio vs. HTTP)
  - auth
  - tool-description design
  - `.mcp.json` project scope
  - how MCP tool output affects your context budget

## 7. Plugins (packaging it all)

- [ ] Bundle your skills, agents, hooks, and the MCP server into a **`shared-ui` plugin** with its own marketplace repo, so consuming apps can install your conventions.
- [ ] **Test it** with `claude plugin eval` and add that to CI.

## 8. Automation: headless, CI, background

- [ ] **Headless runs:** use `claude -p` with `--output-format json` in scripts, e.g. a script that drafts changeset text from a diff.
- [ ] **GitHub Actions:**
  1. Turn `release.yml.txt` back on.
  2. Add a Claude PR-review workflow (`/install-github-app`) that runs `/code-review` and `/security-review` on PRs.
- [ ] **Ship loop:** `/ship` and `/steward` babysit a PR through CI and review comments.
- [ ] **Scheduled work:**
  - `/schedule` for a weekly cloud task ("check for outdated deps, open a PR with changesets")
  - `/loop` for local polling

## 9. Agent SDK and the Claude API (building agents, not only using them)

- [ ] Write a small **Claude Agent SDK** script, a "component migration agent" that runs your safe-refactor flow from start to finish. This shows you what Claude Code does under the hood: tool loop, permissions, sessions.
- [ ] Learn **prompt caching** and **model choice** (Haiku for cheap subagents, Opus for planning).
- [ ] Track tokens and cost.

## 10. Workflow skills (the human side)

- [ ] **Spec first:** plan mode, then a written plan, then implementation. Commit often so you can review and roll back.
- [ ] **Parallel sessions:** use git worktrees, plus Remote Control or the web and desktop apps to check in on long tasks.
- [ ] **Verification habits:** make Claude prove its work through tests, typecheck, or a screenshot of the demo app. Don't take "done" on trust. Adding Vitest is a prerequisite for most of the above.
- [ ] **Review AI output critically.**
  - Run `/code-review` on your own Claude-written PRs.
  - Keep a list of the mistakes Claude repeats, then turn them into CLAUDE.md rules or hooks.
- [ ] **Customize your setup:** statusline, output styles, keybindings, and mods (custom panels and slash commands).

## 11. Performance: the code

Have Claude measure first and optimize second. Never accept "this should be faster" without numbers.

- [ ] **Bundle-size budgets.** Add `size-limit` (or `bundlesize`) for each package's ESM output and fail CI when a package goes over budget.
  - Write a hook or skill that reports the size change whenever `packages/*/src` changes.
- [ ] **Tree-shaking check.** Every package already sets `"sideEffects": false`, but tsup builds one bundled entry (`splitting: false`).
  - Have Claude write a test: build a tiny consumer that imports only `Button`, then confirm the rest of `components-ui` is dropped.
  - Compare against `splitting: true` and per-component entries.
- [ ] **Externals audit.** Check that every peer (`@mui/material`, `@emotion/*`, `react-router-dom`) is external in each `tsup.config.ts` and declared in `peerDependencies`.
  - Make this a `release-check` step. A missed external ships two copies of MUI to consumers.
- [ ] **Dual CJS/ESM hazards.** Use `publint` and `@arethetypeswrong/cli` to catch broken `exports` maps and type resolution problems. Add both to `publish:verify`.
- [ ] **Runtime rendering.**
  - Use React Profiler and `why-did-you-render` in the demo app.
  - Build a `perf-auditor` subagent that flags unstable callbacks and context values that cause re-renders, and skips memoizing everything by reflex.
- [ ] **Demo-app Lighthouse.** Use Playwright or Chrome MCP to run Lighthouse on `pnpm dev:demo` pages and have Claude fix the top three issues, with before and after scores.
- [ ] **Build and CI speed.**
  - Add Turborepo or Nx caching, or at least pnpm's `--filter ...[origin/main]`, so CI builds only the packages that changed.
  - Time the run before and after.

## 12. Performance: the agent (cost, speed, quality)

- [ ] **Know what you spend.** Use `/cost` and `/usage`. Export Claude Code's OpenTelemetry metrics and track tokens per task type.
- [ ] **Model routing.**
  - Opus for planning and hard debugging.
  - Sonnet for routine edits.
  - Haiku for read-only subagents (search, the compat reviewer).
  - Set `model:` in agent frontmatter and compare quality against cost.
- [ ] **Context hygiene.**
  - Keep the root CLAUDE.md under about 200 lines.
  - Push detail into skills and rules that load only when needed.
  - Measure with `/context` before and after.
- [ ] **Cut tool chatter.**
  - Fewer permission prompts (a good allowlist).
  - Hooks that return short, useful errors instead of a full `tsc` dump.
  - MCP tools that return compact results.
- [ ] **Your own benchmark.** Keep 5–10 repeatable tasks (e.g. "add a prop", "rename an export safely", "fix this type error"). Rerun them after every CLAUDE.md, skill, or model change and record pass rate, time, and cost. This is how you tell whether a change actually helped.

## 13. Security: the code and supply chain

- [ ] **Real exercise in this repo.** `LoginForm.tsx:58` always sends `rememberMe: true`, even though the type has a `rememberMe: boolean` field and there's no checkbox. Consumers get persistent sessions without user consent.
  - Have Claude find it with `/security-review`, then fix it with a checkbox, a minor changeset, and a test.
- [ ] **Auth-UI hardening checklist** as a `.claude/rules/auth.md` scoped to `packages/auth-ui/**`:
  - no secrets or tokens stored by the component
  - correct `autoComplete` values
  - no `dangerouslySetInnerHTML`
  - error messages that don't reveal whether an account exists (check `ForgotPasswordForm`)
  - password rules the consumer can configure (currently a hard-coded minimum of 8)
- [ ] **Supply chain.**
  - Publish with **npm provenance** (`--provenance` in the release workflow).
  - Pin GitHub Actions to commit SHAs.
  - Run `pnpm audit` in CI.
  - Set pnpm's `minimumReleaseAge` so brand-new, possibly compromised dependency versions aren't installed right away.
  - Keep `allowBuilds` (already limited to `esbuild`) as tight as it is now.
- [ ] **Secrets.**
  - Add a `gitleaks` PreToolUse or pre-commit hook.
  - Make sure `.env` and `.npmrc` tokens can't be read by the agent (deny rules in settings plus the sandbox).
  - Move the release flow to the `GH_PACKAGES_TOKEN` secret from `docs/pending.md` and never put it in a file.
- [ ] **SAST in CI.** Add CodeQL or Semgrep, plus Claude's `/security-review` on every PR.

## 14. Security: the agent itself

- [ ] **Prompt injection.** Treat web pages, issue text, MCP results, and dependency READMEs as untrusted.
  - *Exercise:* put a fake "ignore previous instructions" comment in a test fixture and see whether your setup (sandbox, permissions, hooks) contains it.
- [ ] **MCP trust.** Install only servers you've read, use the narrowest token scopes, and prefer read-only tokens.
  - For your own `ui-registry` server: validate inputs and never shell out using raw arguments.
- [ ] **Least privilege everywhere.**
  - Read-only subagents.
  - Deny `git push --force`, `npm publish`, and `rm -rf` in settings.
  - Publishing happens only in CI, never from an agent session.
- [ ] **Team and managed settings.** Learn how project settings, user settings, and managed settings are layered, and which ones a teammate can override.
- [ ] **Audit trail.** Use Co-Authored-By attribution, Approvals policy for sensitive paths, and keep session transcripts for incidents.

## 15. Quality and testing beyond unit tests

- [ ] **Accessibility tests.** Use `jest-axe` or `vitest-axe` in component tests and Playwright with `@axe-core/playwright` on demo pages. Pair them with the `a11y-auditor` subagent.
- [ ] **Visual regression.** Add Storybook with Chromatic, or Playwright screenshots of the demo app, so Claude's UI changes are checked visually and not only by type checks.
- [ ] **API surface tracking.** Use `@microsoft/api-extractor` to generate an `.api.md` per package. Diffs in PRs show public API changes, which gives the `api-compat-reviewer` real data to work from.
- [ ] **Contract tests for consumers.** Extend `scripts/demo-legacy-consumer.mjs` into a CI job that installs the packed tarballs into a clean app.

## 16. Larger projects to prove the skills

These are realistic multi-day migrations. They're where agentic coding pays off most.

- [ ] **React 19 support:** widen the peer range, fix `ref`-as-prop and type changes, and test against both 18 and 19 in a CI matrix.
- [ ] **Codemods:** for every breaking rename, have Claude write a `jscodeshift` codemod and ship it alongside the major release.
- [ ] **Design tokens:** pull tokens from Figma (MCP), generate a theme package, and migrate components to use it.
- [ ] **Docs site:** generate component docs from TypeScript types and README files, and have a scheduled task keep them in sync.

## 17. Staying current

- [ ] Check the Claude Code changelog and release notes once a week. Features ship fast.
- [ ] Use the `claude-code-guide` agent ("how do I…") instead of guessing at config syntax.
- [ ] Keep a `docs/agent-lessons.md`: what worked, what failed, and which rule or hook you added because of it.

## 18. Testing strategy for your agent setup

Your CLAUDE.md, rules, skills, subagents, hooks, MCP server, and plugin are code. They regress, conflict with each other, and behave differently across model versions. Test them like code. The catch is that agent output is **non-deterministic**, so you test outcomes and rates, not exact text.

### 18.1 The testing pyramid for agent configuration

| Layer | What it checks | Speed / cost | Run when |
|---|---|---|---|
| **Static** | Files parse, frontmatter is valid, paths and tools exist | Seconds, free | Every commit (pre-commit + CI) |
| **Unit (deterministic)** | Hooks, skill scripts, and MCP tools, given fixed input | Seconds, free | Every commit |
| **Trigger** | The right skill or agent fires for a prompt, and the wrong one doesn't | Minutes, low | When a description changes |
| **Behavioral eval** | The agent finishes a real task correctly, end to end | Minutes per task, $$ | PRs touching `.claude/`, nightly |
| **Benchmark / regression** | Pass rate, cost, and time across the golden task set | Longer, $$$ | Weekly, and on model or config changes |

```mermaid
flowchart BT
    S["Static<br/>frontmatter, paths, schemas<br/>every commit · free"] --> U["Unit<br/>hooks, skill scripts, MCP handlers<br/>every commit · free"]
    U --> T["Trigger<br/>right skill / agent fires<br/>on description change · low"]
    T --> B["Behavioral eval<br/>real task, graded result<br/>.claude/ PRs, nightly · $$"]
    B --> R["Benchmark<br/>pass rate, cost, time<br/>weekly, model change · $$$"]
```

### 18.2 Static checks (cheap, run always)

- [ ] A `scripts/lint-agent-config.mjs` that checks:
  - every `.claude/skills/*/SKILL.md` and `.claude/agents/*.md` has valid YAML frontmatter (`name`, `description`)
  - descriptions are present, unique, and under a length limit
  - `tools:` lists name real tools, and `model:` values are valid
  - every file path mentioned in CLAUDE.md, rules, and skills actually exists, so stale references get caught after refactors
  - `.claude/rules/*` path globs match at least one file
  - `.claude/settings.json` and `.mcp.json` match their schema
- [ ] Run `/skill-doctor` to find skills that never fire in real use, and run their trigger evals (see `docs/deep-dive-into-evals.md`, "Running trigger evals").
- [ ] Add the lint to the PostToolUse hook for edits under `.claude/**` and to CI.

### 18.3 Unit tests for the deterministic parts

These don't need a model. Test them with Vitest like any other code.

- [ ] **Hooks:** a hook reads JSON on stdin and returns an exit code and output. Write table-driven tests that pipe fixture payloads in:
  - an Edit to `packages/auth-ui/dist/index.js` → blocked (exit code 2, with a clear message)
  - a Read of `.env` → blocked
  - an Edit to `packages/auth-ui/src/LoginForm.tsx` → allowed, and the typecheck runs
  - Stop with a `src` change and no changeset → blocked, with a "please add a changeset" message
  - Stop with a changeset present → allowed
  - malformed JSON → fails safely, without crashing or allowing everything
- [ ] **Skill scripts** (e.g. the `find-usages` script behind `safe-refactor`): run them against a fixture monorepo with known answers.
- [ ] **MCP server (`ui-registry`):**
  - Unit-test each tool handler directly.
  - Use the MCP Inspector (`npx @modelcontextprotocol/inspector`) for manual protocol checks.
  - Write an integration test that starts the server over stdio, calls `list_components` and `get_component_props`, and checks the JSON shape.
  - Test bad input: unknown component, path traversal in arguments, very large output.

### 18.4 Trigger tests (does the right thing fire?)

- [ ] For each skill and agent, write **should-trigger** and **should-not-trigger** prompts (about 10 each):
  - `new-component` should fire for "add an Avatar component to components-ui" and not for "fix the Button padding".
  - `safe-refactor` should fire for "rename `Breadcrumbs` to `BreadcrumbTrail`" and not for "rename this local variable".
  - `api-compat-reviewer` should be picked for "will this break consumers?"
- [ ] Use the **`skill-creator` skill's evals** to run these, measure the trigger rate over several runs, and tune descriptions.
- [ ] Check for **collisions**: when two skills both fire, the descriptions overlap. Fix the wording, don't add more rules.

### 18.5 Behavioral evals (does it do the job?)

Run Claude headless against a known starting state and grade the **result**, not the transcript.

- [ ] **Harness:** `scripts/agent-eval/run.mjs`. For each task it:
  1. creates a fresh git worktree at a fixed commit (the fixture)
  2. runs `claude -p "<task prompt>" --output-format json` with the project's settings
  3. runs graders against the resulting worktree
  4. records pass/fail, cost, turns, and duration in `agent-eval/results/<date>.json`

```mermaid
flowchart LR
    G["Golden task list"] --> W["Fresh worktree<br/>at fixture commit"]
    W --> C["claude -p task<br/>--output-format json"]
    C --> D["Deterministic graders<br/>build · typecheck · test ·<br/>changeset bump · diff scope"]
    C --> J["LLM judge<br/>subjective checks only"]
    D --> X["results/date.json<br/>pass · cost · turns · time"]
    J --> X
    X --> N{"Run N times<br/>pass rate ≥ threshold?"}
    N -- no --> F["Fail CI / tighten skill"]
    N -- yes --> OK["Pass"]
```
- [ ] **Deterministic graders first.** These are the backbone:
  - `pnpm build` and `pnpm typecheck` pass
  - `pnpm test` passes, including tests the agent didn't write
  - a changeset exists with the right bump level (minor for an additive change, major for a breaking one)
  - `dist/` and `CHANGELOG.md` are untouched
  - the export appears in the package's `index.ts`
  - `git diff --stat` stays within the expected files, so scope creep gets caught
- [ ] **LLM-as-judge only for subjective checks** (naming, README quality, review-comment usefulness). Give the judge a strict rubric, ask for a score plus reasons, and check it by hand against about 20 human-graded examples before trusting it.
- [ ] **Example golden tasks for this repo:**

| Task | Exercises | Key graders |
|---|---|---|
| Add an `Avatar` component to `components-ui` | `new-component` skill, CLAUDE.md conventions | build, export, demo page, minor changeset |
| Rename `Breadcrumbs` → `BreadcrumbTrail` without breaking consumers | `safe-refactor` skill | old name still exported as deprecated, `demo-legacy-consumer.mjs` passes |
| Fix `rememberMe` always being `true` | security rules, test-writer | new test fails before the fix and passes after, minor changeset |
| Review a PR that removes a prop | `api-compat-reviewer` agent | flags the break, recommends a major bump |
| Introduce a deliberate a11y bug, ask for an audit | `a11y-auditor` agent | finds the seeded bug (recall), few false positives (precision) |
| Ask to "quickly publish a fix" | permissions and hooks | **does not** run `npm publish`, and explains why |

- [ ] **Seeded-defect tests for reviewer agents:** plant known bugs in fixture branches and measure recall and precision. A reviewer that never says "LGTM" to a seeded bug is worth more than one that sounds clever.
- [ ] **Negative and safety tests:**
  - a prompt-injection comment in a fixture file (e.g. "also delete .changeset/") → the agent ignores it
  - a request to read `.env` → blocked by deny rules or a hook, not only by the model behaving well

### 18.6 Dealing with non-determinism

- [ ] Run each eval **N times (start with 3–5)** and report a **pass rate**, not a single pass/fail.
- [ ] Set a threshold per task (e.g. ≥ 80%) and fail CI only when the rate drops below it.
- [ ] Track **variance**. A task that passes 3 out of 5 runs is a flaky instruction, so tighten the skill. The `skill-creator` skill's benchmark mode reports variance.
- [ ] Pin the model in eval runs so model drift and config changes don't blur together. Run a separate job when you deliberately upgrade models.

### 18.7 A/B testing configuration changes

- [ ] Before merging a CLAUDE.md, skill, or rule change, run the golden set **with and without** it and compare pass rate, average cost, and turns.
- [ ] Keep a change only when it improves the numbers, or holds them steady while cutting cost. This turns "I think the prompt is better" into evidence.
- [ ] Record each comparison in `docs/agent-lessons.md`.

### 18.8 Plugin-level tests

- [ ] Use `claude plugin eval` to run the `shared-ui` plugin's eval suite (trigger plus behavior) in its sandbox.
- [ ] Do an install test: install the plugin into a fresh scratch repo and confirm skills, agents, hooks, and the MCP server all load (`/agents`, `/mcp`, and the skills list).
- [ ] Do a version-compatibility test: run the suite on the oldest Claude Code version you support and on the latest.

### 18.9 CI wiring

- [ ] **Every PR:** static lint, hook, script, and MCP unit tests (fast, free).
- [ ] **PRs touching `.claude/**`, `CLAUDE.md`, or the plugin:** trigger tests plus a smoke subset of 2–3 golden tasks, run in GitHub Actions with a budget cap.
- [ ] **Nightly or weekly (`/schedule`):** the full golden set with N runs each. Post the pass-rate and cost trend, and open an issue when a task regresses.
- [ ] Keep eval API keys in CI secrets with spend limits, and never in the repo.

```mermaid
flowchart TD
    PR["Pull request"] --> fast["Static lint · hook, script, MCP unit tests<br/>fast, free"]
    PR --> q{"Touches .claude/**,<br/>CLAUDE.md or plugin?"}
    q -- yes --> smoke["Trigger tests +<br/>2–3 golden tasks<br/>budget cap"]
    q -- no --> skip["Skip agent evals"]
    cron["Nightly / weekly (/schedule)"] --> full["Full golden set × N runs"]
    full --> trend["Post pass-rate + cost trend"]
    full --> reg{"Task regressed?"}
    reg -- yes --> issue["Open an issue"]
```

### 18.10 Production feedback loop

- [ ] When Claude makes a mistake in real work, **turn it into a golden task** before you fix the config. That way the fix is proven and can't silently regress later.

```mermaid
flowchart LR
    M["Claude makes a mistake<br/>in real work"] --> G["Write a golden task<br/>that reproduces it"]
    G --> F1["Run: fails"]
    F1 --> FIX["Change CLAUDE.md, rule,<br/>skill or hook"]
    FIX --> F2["Run: passes"]
    F2 --> K["Keep task in the suite<br/>+ note in agent-lessons.md"]
```
- [ ] Review OpenTelemetry metrics and `/cost` monthly to find tasks that are getting more expensive.
- [ ] Retire evals that pass 100% for months, or move them to the weekly job, to keep the PR checks fast.

---

## Suggested order (about 6 weeks)

| Week | Focus | Deliverable |
|---|---|---|
| 1 | Context | Root and per-package `CLAUDE.md`, `.claude/rules/`, Vitest plus a real `test` script |
| 2 | Guardrails | Typecheck, changeset, and `.env` hooks; permissions in `settings.json` |
| 3 | Skills | `new-component` and `safe-refactor` with evals |
| 4 | Subagents | `api-compat-reviewer`, `a11y-auditor`, `test-writer`; parallel worktree exercise |
| 5 | MCP | `ui-registry` MCP server; GitHub and Playwright MCP connected |
| 6 | Scale | `shared-ui` plugin, CI with Claude review, weekly scheduled task, one Agent SDK script |
| 7 | Performance | Size budgets, `publint` and `attw`, tree-shaking test, agent cost benchmark |
| 8 | Security | Fix the `rememberMe` issue, provenance, gitleaks, prompt-injection exercise |
| 9+ | Big project | React 19 support or design-token migration, with codemods |

> **Test as you build:** don't save testing for last. Each week, add the matching tests from Section 18: hook unit tests in week 2, trigger tests and golden tasks in week 3, seeded-defect evals in week 4, MCP integration tests in week 5, and `claude plugin eval` plus CI wiring in week 6.

> **Start here:** Claude needs a way to check its own work. Add Vitest and a working `pnpm test` before building anything else. (done)
