# Cheat sheet

Quick lookup: "I want to do X → use Y". Covers Claude Code built-ins, this repo's own skills/agents, and the pnpm commands.

---

## 1. Built-in skills (Claude Code / Anthropic)

Invoke by asking in plain words, or type `/<name>`.

| I want to… | Use | Notes |
|---|---|---|
| Create, edit or improve a skill; optimise its description; benchmark it | `skill-creator` | Skill files live in `.claude/skills/<name>/SKILL.md` |
| Add/fix hooks ("whenever X, do Y"), permissions, env vars, settings.json | `update-config` | Hooks run in the harness — memory can't do "every time X" |
| Rebind keyboard shortcuts / chords | `keybindings-help` | Edits `~/.claude/keybindings.json` |
| Configure the status line | `/statusline` (statusline-setup agent) | |
| Cut down permission prompts | `fewer-permission-prompts` | Scans transcripts, adds an allowlist to `.claude/settings.json` |
| Review a diff / PR for bugs | `/code-review [low…xhigh] [target]` | `--fix` applies findings, `--comment` posts to PR |
| Deep cloud review of a branch/PR | `/code-review ultra [PR#]` | User-triggered and billed (`/ultrareview` = old alias) |
| Clean up / simplify changed code (quality, not bugs) | `/simplify` | |
| Security review of pending changes | `/security-review` | |
| Commit, push, open PR, then babysit it | `/ship` | Only when *you* type it |
| Babysit an existing PR (CI, conflicts, comments) | `/steward` | Only when *you* type it |
| Run something repeatedly on an interval | `/loop [interval] <prompt>` | No interval = self-paced |
| Schedule a cloud agent (cron or one-off) | `/schedule` | |
| Start / screenshot the app to check a change | `/run` | |
| Generate a CLAUDE.md for a repo | `/init` | |
| Build a chart / dashboard | `dataviz` | |
| Claude API / Anthropic SDK questions | `claude-api` | |
| Make a Claude Code mod (theme, panel, hook on tool calls) | `plugin-authoring` | |
| Work with Word / PDF / PowerPoint / Excel files | `docx` / `pdf` / `pptx` / `xlsx` | |
| Multi-source research report | `deep-research` | |

---

## 2. This repo's skills (`.claude/skills/`)

| I want to… | Use | Notes |
|---|---|---|
| Add a brand-new component to a library | `new-component` | Component, export, tsup externals, demo section, README, minor changeset |
| Rename / replace / deprecate / remove a published prop or component; bump a peer floor | `safe-refactor` | Required for Breadcrumbs, Sidebar/NavigationPanel, DatePicker/CalendarField, peer ranges |
| Check "are we ready to release?" | `release-check` | Read-only: syncpack, tarball `workspace:` check, externals vs peers, changesets |
| Version and publish | `/release` | Manual only (`disable-model-invocation: true`) |
| Run a skill's eval suite | `run-evals` | Runs in an isolated worktree; default `--runs 1` |
| Do several tasks with parallel subagents and merge | `parallel-subagents` | Each in its own worktree; merges to a new integration branch, never `main` |

---

## 3. Subagents (`.claude/agents/` + built-in)

| I want to… | Agent | Edits files? |
|---|---|---|
| Write Vitest + RTL tests for one package | `test-writer` | Yes (one package per run) |
| Check a component/diff for accessibility | `a11y-auditor` | Only if asked to fix |
| Find breaking API changes vs the last release / what bump is needed | `api-compat-reviewer` | No |
| Search widely across the codebase | `Explore` | No |
| Plan an implementation | `Plan` | No |
| Ask how Claude Code / Agent SDK / API / plugin eval works | `claude-code-guide` | No |
| Fetch a web page | `web-fetch` | No |
| Anything else multi-step | `general-purpose` | Yes |

Manage agents with `/agents`. Agent file = Markdown with frontmatter (`name`, `description`, `tools`, `model`).

---

## 4. Where things live

| What | Location | Scope |
|---|---|---|
| Project instructions | `CLAUDE.md`, `packages/*/CLAUDE.md` | Checked in |
| Personal global instructions | `~/.claude/CLAUDE.md` | You, all projects |
| Path-scoped rules | `.claude/rules/*.md` (`paths:` frontmatter) | Load when matching files are touched |
| Project skills | `.claude/skills/<name>/SKILL.md` (+ `references/`, `scripts/`, `evals/`) | Checked in |
| Personal skills | `~/.claude/skills/` | You |
| Subagents | `.claude/agents/*.md` | Checked in |
| Shared settings (hooks, permissions) | `.claude/settings.json` | Checked in |
| Local settings | `.claude/settings.local.json` | Not committed |
| User settings | `~/.claude/settings.json` | You, all projects |
| Keybindings | `~/.claude/keybindings.json` | You |
| Auto-memory | `~/.claude/projects/<project>/memory/` (`MEMORY.md` index) | You, this project |

### Rules in this repo

| Rule file | Applies to |
|---|---|
| `changesets.md` | `.changeset/**`, `packages/*/CHANGELOG.md` |
| `components.md` | `packages/*/src/components/**` |
| `packaging.md` | `packages/*/package.json`, `tsup.config.ts`, `.syncpackrc` |
| `testing.md` | `*.test.ts(x)`, `src/test/**`, `vitest.config.ts` |

---

## 5. Slash commands (built-in)

| Command | Does |
|---|---|
| `/help` | List commands |
| `/config` | Theme, model and simple settings |
| `/model` | Switch model |
| `/fast` | Toggle fast mode |
| `/memory` | Open/edit CLAUDE.md and memory |
| `/hooks` | View configured hooks |
| `/permissions` | View/edit allow & deny rules |
| `/agents` | Create/manage subagents |
| `/mcp` | Manage MCP servers |
| `/plugin` | Install/manage plugins |
| `/sandbox` | Manage Bash sandbox restrictions |
| `/context` | See what's using the context window |
| `/compact` | Summarise the conversation to free context |
| `/clear` | Start fresh |
| `/resume` | Pick up an earlier session |
| `/rewind` | Roll back conversation/code to an earlier point |
| `/copy` | Copy a response (or a code block) to clipboard |
| `/cost` | Token/cost usage |
| `/doctor` | Diagnose installation |

---

## 6. Input shortcuts

| Key / prefix | Does |
|---|---|
| `!<cmd>` | Run a shell command; output lands in the chat |
| `@<path>` | Mention a file |
| `/<name>` | Run a slash command or skill |
| `Shift+Tab` | Cycle permission modes (default / accept edits / plan / auto) |
| `Esc` | Interrupt Claude |
| `Esc Esc` | Rewind to an earlier message |
| `Ctrl+O` | Toggle full transcript view |

---

## 7. pnpm commands (this repo)

| Task | Command |
|---|---|
| Install | `pnpm install` |
| Demo app (http://localhost:5173) | `pnpm dev:demo` |
| Watch one library (alongside the demo) | `pnpm --filter @mansi-manhas/<pkg> dev` |
| Build everything | `pnpm build` |
| Build one package | `pnpm --filter @mansi-manhas/<pkg> build` |
| Typecheck everything (builds first) | `pnpm typecheck` |
| Typecheck one package | `pnpm --filter @mansi-manhas/<pkg> typecheck` |
| Peer range consistency | `pnpm lint:versions` |
| Check packed tarballs for `workspace:` | `pnpm run publish:verify` |
| Add a changeset | `pnpm changeset` |
| Run a skill's evals | `claude plugin eval … --runs 1` (via `run-evals`) |

### Gotchas

| Don't | Do instead |
|---|---|
| `npm publish` | `/release` (`pnpm changeset publish`) — npm ships `workspace:*` literally |
| Edit `dist/` | Edit `src/`, then rebuild the package |
| Typecheck dependents straight after editing a library | Rebuild that library first — consumers read `dist/` |
| Change a published package without a changeset | `pnpm changeset` |
| Rename/remove a public prop directly | `safe-refactor` |
| `pnpm test` | No test runner at root — use `pnpm typecheck` + demo app |
