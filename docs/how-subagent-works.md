# How a Claude Code subagent works

*When a subagent helps, when it hurts, and the settings that control it. Examples use this repo.*

A **subagent** is a second Claude that the main session (the **parent**) starts with the `Agent` tool. It gets its own context window, does a task, and returns **one final report** to the parent. The parent sees only that report. It doesn't see the files the subagent read or the commands it ran, and neither does the user, so the parent has to pass on anything that matters.

```mermaid
flowchart LR
    P["Parent session<br/>(full conversation)"] -- "prompt (the brief)" --> S["Subagent<br/>(own, empty context)"]
    S -- "reads files, runs tools" --> S
    S -- "one final report" --> P
    P -- "relays what matters" --> U(["User"])
```

Everything in the rest of this doc comes from that design. The subagent's context is separate from the parent's, which is good for isolation and bad because it starts knowing nothing.

---

## 1. When a subagent helps

| Benefit | Why it works | Example in this repo |
| --- | --- | --- |
| **Isolated context** | The subagent can read 40 files, and the parent only takes in a short conclusion. The parent's context stays clean for the actual work. | "Which components across all four libraries still import from `@mui/lab`?" An `Explore` agent sweeps `packages/*/src` and returns a list. |
| **Parallel fan-out** | Several subagents run at the same time on independent pieces. | Audit `auth-ui`, `navigation-ui` and `user-profile-ui` READMEs against their `src/index.ts` exports, with one agent per package. |
| **A different role or limits** | A custom agent can have a narrower toolset, a cheaper model, or its own system prompt. | A read-only reviewer that can't use `Edit`/`Write`, so it can't "fix" things while it reviews. |
| **Background work** | Subagents run in the background, and the parent is notified when one finishes. | A long `pnpm build && pnpm typecheck` investigation runs while the parent keeps working. |

## 2. When a subagent hurts

| Cost | Why | Example in this repo |
| --- | --- | --- |
| **It starts cold** | A fresh subagent hasn't seen the conversation. It has to rediscover what the parent already knew, such as the dependency graph or the fact that consumers read `dist/`, and it does that by reading files again. | You ask a subagent to "update Breadcrumbs" without telling it about the `safe-refactor` skill. It renames the prop directly and breaks consumers. |
| **It costs more** | Each spawn has its own system prompt, its own tool calls and its own file reads. Five agents reading the same `CLAUDE.md` pay for it five times. | You spawn an agent to read a single file that the parent could have opened with one `Read` call. |
| **The brief loses information** | The parent has to put everything into one prompt. Anything left out is unknown to the subagent. | You forget to say "rebuild `components-ui` before typechecking dependents", so the subagent typechecks against an old `dist/`. |
| **Sequential work doesn't parallelize** | If step B needs step A's output, parallel agents just wait for each other or clash. | A change to `components-ui`, then a rebuild, then updates to `navigation-ui`. This has to happen in order. |
| **It's an extra layer** | The user can't see the subagent's work, and the report can be wrong or incomplete. The parent has to check it. | An agent reports that typecheck passed, but it only ran typecheck on one package. |

**Rule of thumb:** use a subagent when the work is **large, self-contained and easy to brief**, and when you only need the **conclusion**. Do it inline when it's small, when it depends on the conversation, or when it's sequential. A deterministic script beats both. The `safe-refactor` skill uses `scripts/find-usages.mjs` instead of an agent search because a script gives the same answer every time.

```mermaid
flowchart TD
    Q{"Is the task big enough that<br/>its file reads would clutter<br/>the parent's context?"}
    Q -- No --> I["Do it inline"]
    Q -- Yes --> D{"Does it depend on<br/>things only said<br/>in this conversation?"}
    D -- "Yes, a lot" --> F["Fork<br/>(inherits context)"]
    D -- "No, easy to brief" --> P{"Independent pieces<br/>that edit files in parallel?"}
    P -- Yes --> W["Fresh agents with<br/>isolation: worktree"]
    P -- No --> A["One fresh agent<br/>(e.g. Explore)"]
```

---

## 3. Three ways a subagent gets started

People say "subagent" for three different things. They're set up in different places, and they start with different context.

| | **A. Ask in chat** | **B. Custom agent file** | **C. Skill with `context: fork`** |
| --- | --- | --- | --- |
| What you do | Type something like "use a subagent to…" or "fork yourself and…" in the Claude Code chat | Write `.claude/agents/<name>.md` once | Add `context: fork` to a skill's `SKILL.md` frontmatter |
| Who starts it | Claude, by calling the `Agent` tool | Claude, by calling the `Agent` tool with that agent's name. Claude can pick it on its own when the description matches, or you can name it in chat. | The skill itself. Whenever the skill runs, it runs in a subagent. |
| What you control | Only what you say in chat: fresh agent or fork, a built-in type (`Explore`, `Plan`, `general-purpose`), the model, `isolation: "worktree"`. Claude picks the actual settings. | Fixed settings: `tools`, `model`, the system prompt (the file body), and which skills it preloads | The skill's instructions become the subagent's task, and an `agent:` field picks which agent type runs it |
| Starting context | **Fresh agent:** your setup but not the chat (see section 7). **Fork:** a copy of the whole conversation. | Your setup plus its own system prompt. Never the chat. | The skill's content. Not the chat (see the warning below). |
| Reusable? | No. You describe it again each time. | Yes. It's checked into the repo. | Yes. It's part of the skill. |

**A and B use the same mechanism.** A custom agent file doesn't add a new way to start agents. It saves a set of settings under a name so you don't have to describe it every time. When you ask in chat, the `Agent` tool call might still use one of your custom agents if its description fits.

**Watch out for the word "fork".** It means two different things:
- **`subagent_type: "fork"`** (A): Claude forks *itself*, and the subagent gets the whole conversation so far. You get this by saying "fork" in chat. There's no file to write.
- **`context: fork`** (C): a **skill** frontmatter field. It is **not** a custom agent field. It runs the skill in a separate context so the skill's file reads don't fill up your main chat. According to the Claude Code docs, that subagent does **not** see the conversation history, so it behaves like a fresh agent. I haven't tested this here.

---

## 4. Defining a custom subagent: `model` and `tools` frontmatter

Custom agents are Markdown files with frontmatter. The body is the agent's system prompt.

- Project-level: `.claude/agents/<name>.md` (checked in and shared with the team)
- User-level: `~/.claude/agents/<name>.md` (your own, across all projects)

```markdown
---
name: peer-range-auditor
description: Read-only audit of peerDependencies across the @mansi-manhas packages. Use when
  asked whether peer ranges are consistent or whether a peer bump is safe.
tools: Read, Grep, Glob, Bash
model: haiku
---

You audit peer dependency ranges in a pnpm monorepo. Run `pnpm lint:versions`, then compare each
package.json's peerDependencies with the tsup `external` list. Report mismatches as a table.
Never edit files.
```

| Field | What it does | Notes |
| --- | --- | --- |
| `name` | The id the parent uses to pick the agent (`subagent_type`). | Use kebab-case. |
| `description` | Tells the parent **when** to use this agent. | Same idea as a skill's description: it decides when the agent is chosen. Be specific about the triggers. |
| `tools` | An allowlist of tools the agent can use. | If you **omit** it, the agent inherits all of the parent's tools. If you list them, the agent gets only those. Leave out `Edit`/`Write` for read-only agents. |
| `model` | Which model runs the agent: `haiku`, `sonnet`, `opus`, or `inherit`. | Use a cheaper or faster model for mechanical work like search or lint triage, and a stronger one for review or design. The parent can override it per call with the `model` parameter. |
| `skills` | Skills whose full instructions load into the agent when it starts. | Without this field, the agent only sees skill descriptions and has to choose a skill itself (see section 7). Use it when the agent must always follow a particular skill, e.g. `skills: safe-refactor`. |

There's no `context: fork` field for agents. That field belongs to skills (see section 3).

The built-in types are configured the same way. `Explore` is read-only (no `Edit`/`Write`) and suited to wide searches. `Plan` is read-only and returns an implementation plan. `general-purpose` has every tool.

---

## 5. Forks vs. fresh agents

When Claude calls the `Agent` tool (path A or B in section 3), the subagent starts in one of two ways. They handle the cold-start problem differently.

| | **Fresh agent** (`subagent_type: "Explore"`, a custom agent, or none) | **Fork** (`subagent_type: "fork"`) |
| --- | --- | --- |
| Starting context | No conversation. It has its system prompt, your global and project `CLAUDE.md`, the skill descriptions, and the brief Claude writes. Section 7 shows exactly what it sees. | A copy of the parent's **whole conversation** up to that point. |
| Model | Its own `model` (from frontmatter or a per-call override). | Always the parent's model. A `model` override is ignored. |
| Briefing | You have to explain everything. | You can say "do the thing we just discussed", because it already knows. |
| Can it spawn more agents? | No. | No. It does the work itself. |
| Best for | Self-contained tasks with a clear input and output. Different roles or toolsets. | Side quests that depend on the conversation, such as "try approach B in the background while I continue with A". |
| Downside | Starts cold. | Carries the parent's context, so it doesn't save context the way a fresh agent does. It can't be given a narrower toolset. |

In both cases the subagent's tool output stays out of the parent's context, and only the final report comes back. To continue a finished agent with its context intact, send it a message (`SendMessage` with its id). A new `Agent` call starts over.

---

## 6. `isolation: "worktree"` for parallel edits

Parallel agents that **edit files** in the same checkout will overwrite each other's changes. `isolation: "worktree"` gives each agent its own `git worktree`, which is a separate working directory on its own branch that shares the same `.git`.

```mermaid
flowchart LR
    M["main checkout"] --> W1["worktree A<br/>agent: add Tooltip to components-ui"]
    M --> W2["worktree B<br/>agent: add LogoutButton to auth-ui"]
    W1 -- "branch" --> R(["You review and merge"])
    W2 -- "branch" --> R
```

- Each agent edits, builds and typechecks in its own directory without touching the others or your working tree.
- If an agent changes nothing, its worktree is cleaned up automatically. Otherwise you get a branch to review and merge.
- In this repo, worktrees live in `.claude/worktrees/`.

**Caveats for this monorepo:**
- Every worktree needs its own `pnpm install` and its own `dist/` builds, because `dist/` is gitignored and not shared. That makes each one slower and more expensive.
- Parallel edits still conflict at **merge** time if they touch shared files, such as `components-ui/src/index.ts`, `pnpm-lock.yaml`, or the demo app's showcase page. Split the work so that each agent owns different files.
- Each change to a published package still needs its own changeset.
- Read-only agents (`Explore`, reviewers) don't need worktrees. Use isolation only when agents **write** files.

---

## 7. Tested: what a fresh subagent actually sees

*Tested 2026-12-01 in this repo.* From a Claude Code chat, Claude started a fresh `general-purpose` subagent (path A, not a fork). It was told not to read files or run tools, and to report only what was already in its context at startup.

| Context source | Loaded? | Explanation |
| --- | --- | --- |
| **The chat conversation** | **No** | The only trace was `docs/how-subagent-works.md` appearing as an untracked file in the git status snapshot. Decisions, preferences and anything said only in chat don't reach the subagent unless the brief includes them. |
| Global `~/.claude/CLAUDE.md` | Yes | Your personal instructions reach the subagent. |
| Project `CLAUDE.md` | Yes | Your repo instructions reach the subagent. |
| Per-package `CLAUDE.md` | Not at startup | These load only when work touches files in that package. The main chat works the same way, so this isn't a subagent limitation. |
| `.claude/rules/*.md` | Not at startup | All three rules here are scoped to paths: `components.md` to `packages/*/src/components/**`, `packaging.md` to `package.json`/`tsup.config.ts`, and `changesets.md` to `.changeset/**`. They load when the agent works on a matching file. The main chat hadn't loaded them either. |
| Skills | Yes, but only the descriptions | It had the `Skill` tool and could see every skill (`safe-refactor`, `new-component`, `release-check`, …). It uses one only if the task as written matches the skill's description. |
| Tools | Same as the parent | No custom agent narrowed them. Some tools had to be loaded before use. |
| Auto-memory | **No** | Facts saved to Claude's memory in the main session don't reach the subagent. |
| Git status, environment, sandbox settings | Yes | It got the same startup snapshot. |

**Cost:** about **34k tokens and 0 tool calls**. That's the price of starting cold: system prompt, instructions, the skill list and a short answer, before any real work.

### What this means in practice

- A fresh subagent **follows your rules** (`CLAUDE.md`, and the path rules once it touches matching files) and **can use your skills**. It doesn't ignore your setup.
- What it **misses** is the conversation. If the chat said "use `safe-refactor` for this" or "we decided not to touch the demo app", that has to go in the brief, or a fork has to be used.
- To make sure an agent always follows a skill, add the skill to the agent's `skills:` frontmatter (path B), or say in chat which skill the subagent must use, so Claude puts it in the brief.

---

## Quick checklist before spawning

1. Could I just do this inline with a couple of `Read`/`Grep` calls? If yes, do it inline.
2. Is there a script that already answers this? If yes, run the script.
3. Does the agent need this conversation? If yes, fork. If no, use a fresh agent with a complete brief.
4. Is the work read-only? If yes, use `Explore` or a custom agent without `Edit`/`Write`, possibly on `haiku`.
5. Will several agents edit files at once? If yes, use `isolation: "worktree"` and give each agent its own files.
6. When the report comes back, verify it and pass the important parts on to the user.
