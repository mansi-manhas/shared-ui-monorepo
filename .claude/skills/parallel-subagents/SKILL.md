---
name: parallel-subagents
description: Split work across several subagents running in parallel, each in its own git worktree, then merge their results on a new integration branch cut from main. Never merge into main itself. Use when the user asks for multiple subagents, parallel agents or "do these tasks in parallel and merge", or when you dispatch more than one subagent that edits files. Not for a single subagent, and not for read-only subagents (Explore, api-compat-reviewer, a11y-auditor without fixes) that change nothing.
---

# Parallel subagents

Each subagent that edits files works in its own worktree on its own branch. The results come together on a fresh integration branch created from `main`. The main checkout and `main` itself are never a subagent's working directory and never the merge target.

## Steps

1. **Split the work** into tasks that touch separate files where possible. Say which package or files each task owns. Two subagents editing the same file (`src/index.ts`, a README table, `ShowcasePage`) will conflict. Give one task ownership of that file, or leave it for the merge step. Each task's prompt must be self-contained: the subagent starts cold.

2. **Dispatch each editing subagent with `isolation: "worktree"`.** Launch independent ones in the same message so they run at once. Tell each subagent:
   - to commit its work on its worktree branch, with a clear message, before it finishes
   - not to push, not to merge, not to switch to or edit `main`
   - to run its own checks first (`pnpm --filter <pkg> build`, then `pnpm typecheck`), and to report the branch name, the files it changed and the check results

   Read-only subagents can skip the worktree.

3. **Wait for every subagent to finish.** Don't merge partial results. If one failed or left nothing committed, report it. Re-dispatch it or ask the user. Don't do its task in the main checkout.

4. **Create the integration branch from `main`.** Use a new worktree, so the checkout the user works in stays as it is:

   ```bash
   git worktree add -b integrate/<topic>-<YYYYMMDD> .claude/worktrees/integrate-<topic> main
   ```

   `.git/worktrees` is read-only in the sandbox, so run `git worktree add`/`remove` outside it. If `integrate/<topic>…` already exists, pick a new suffix. Never reuse or reset a branch the user made.

5. **Merge each subagent branch into the integration branch**, one at a time, inside the integration worktree:

   ```bash
   git merge --no-ff <subagent-branch> -m "merge: <task summary>"
   ```

   Resolve conflicts by keeping both sides' intent. Shared lists (index exports, README rows, showcase sections) usually need both entries. If a conflict needs a judgment call about behaviour, stop and ask the user.

6. **Verify the combined result** in the integration worktree: run `pnpm install` if any `package.json` changed, then `pnpm build`, `pnpm typecheck` and `pnpm lint:versions`. Check there's a changeset for each published package that changed (one per package; merged changesets must not contradict each other). Fix integration breakage in a new commit on the integration branch.

7. **Report** the integration branch name and its worktree path. List what each subagent did and which conflicts you resolved and how. Give the check results. Leave merging into `main`, pushing and opening a PR to the user, or do them only when asked.

## Rules

- Never merge into `main`, commit on `main`, or push any branch unless the user asks.
- Never let a subagent edit the main checkout. Never do a subagent's task there yourself.
- Once the integration branch is verified, offer to remove the subagent worktrees. Removing them is the user's decision. Keep the integration worktree until the user is done with it.
- Follow the package CLAUDE.md files and skills (`new-component`, `safe-refactor`) inside each subagent's task, as you would for a single change.
