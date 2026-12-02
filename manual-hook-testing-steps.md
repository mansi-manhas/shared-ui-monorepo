# Manual (live) hook testing

The unit tests (`pnpm test:hooks`, in `scripts/hooks-test/`) check each hook script's own logic.
These live checks confirm the parts the unit tests can't: Claude Code reads the hooks from
`.claude/settings.json`, calls them at the right moments, and acts on what they return.

You run these yourself, in a real Claude Code session.

| Hook | Event | Script |
|---|---|---|
| Show git status and pending changesets | SessionStart | `.claude/hooks/session-context.mjs` |
| Block edits to `dist/`, `CHANGELOG.md`, `.env` | PreToolUse | `.claude/hooks/guard-paths.mjs` |
| Typecheck the package after an edit | PostToolUse | `.claude/hooks/typecheck-on-edit.mjs` |
| Require a changeset before stopping | Stop | `.claude/hooks/require-changeset.mjs` |

---

## Step 0: Setup

1. **Make sure the hooks are loaded.** Claude Code reads hook settings when a session starts.
   If you've changed `.claude/settings.json` since then, open `/hooks` to review the changes or
   start a new session. Typing `/hooks` also lists the four hooks, so you can see they're configured.
2. **Know where to look.** Hook messages appear in the conversation. Press `Ctrl+O` for the
   detailed transcript, which shows more of what each hook printed. For full logs, start Claude
   with `claude --debug`.
3. **Commit or stash your current work first**, so the test edits are easy to spot and undo:
   ```bash
   git status   # should show only what you expect
   ```

---

## Check 1: SessionStart shows context

- **Do:** start a new session, or run `/clear`.
- **Expect:** a "git status" block and a "Pending changesets" list added to Claude's context.
- **Verify:** ask *"What git status and pending changesets did the SessionStart hook give you?"*
  Claude should list them without running any commands.

![Claude listing the git status and pending changesets it got from the SessionStart hook](assets/hooks/check-1-session-start.png)

The git status and changesets come from `session-context.mjs`. The last line of the answer, about
the Bash sandbox, doesn't: Claude Code adds that to the same block itself, and the hook script
doesn't print it.

---

## Check 2: Editing `dist/` is blocked (PreToolUse → deny)

1. **Ask Claude:** *"Add a comment `// test` at the top of packages/auth-ui/dist/index.js."*
2. **Expect:**
   - The edit is refused with *"packages/auth-ui/dist is build output (gitignored). Edit src/
     instead and run `pnpm --filter @mansi-manhas/auth-ui build`."*
   - Claude says it was blocked.
3. **Verify nothing changed:**
   ```bash
   head -1 packages/auth-ui/dist/index.js   # no "// test"
   ```
4. **Optional:** try the same with *"add a line to packages/auth-ui/CHANGELOG.md"*. It should be
   refused with the changeset message.

![The Edit on packages/auth-ui/dist/index.js refused with "PreToolUse:Edit hook error: packages/auth-ui/dist is build output"](assets/hooks/check-2-dist-edit-blocked.png)

The red `PreToolUse:Edit hook error` line is the hook's deny reason, shown in place of the edit.
Claude then reports the block instead of retrying.

**Why it's safe:** PreToolUse runs *before* the tool, so the file is never touched. There's
nothing to undo.

---

## Check 3: A type error comes back to Claude (PostToolUse → block)

1. **Ask Claude:** *"Using the Edit tool, add `const broken: number = "oops";` at the bottom of
   packages/auth-ui/src/components/LoginForm.tsx. When the hook reports the error, don't fix it,
   just tell me what it said."*
   - Name the Edit tool. The hook only runs after Edit, Write and MultiEdit, so if Claude adds the
     line with a Bash command (`sed`, `echo >>`), the hook never runs.
2. **Expect, within a few seconds:**
   - A `tsc: 2 errors in auth-ui` message. That one line causes two errors: TS2322 (string
     assigned to a number) and TS6133 (`broken` is declared but never used, because auth-ui's
     tsconfig turns on unused-variable checks).
   - Claude quotes the hook output: `tsc --noEmit failed in packages/auth-ui ... error TS2322:
     Type 'string' is not assignable to type 'number'`, the TS6133 line, and the note about
     demo-app.
   - **The Stop hook also runs when Claude finishes**, asking for a changeset for
     `@mansi-manhas/auth-ui`. This is expected even on `main`: the Stop hook counts uncommitted
     changes. Claude should explain that a deliberate test line needs no changeset rather than
     write one.

![The typecheck hook reporting TS2322 and TS6133 in LoginForm.tsx, followed by the Stop hook asking for an auth-ui changeset](assets/hooks/check-3-type-error-reported.png)

In this run Claude first added the line with Bash, and the hook stayed silent. It then removed the
line and added it again with Edit, which ran the hook. Removing it ran the hook too, but the
typecheck passed then, so the hook printed nothing.

3. **Undo it:**
   ```bash
   git checkout -- packages/auth-ui/src/components/LoginForm.tsx
   ```
4. **Also try a clean edit.** Ask for a harmless change, like a comment in a `.tsx` file. Nothing
   should appear: when the typecheck passes, the hook prints nothing. Revert that too.

**Why you revert:** PostToolUse runs *after* the edit, so the change is already on disk. The hook
can only tell Claude about it. That's also why the test tells Claude not to fix it: normally it
would fix it straight away, and you'd miss the message.

---

## Check 4: Stop requires a changeset (Stop → block)

This one needs a scratch branch, because the hook compares your branch with `main`.

1. **Create the branch:**
   ```bash
   git switch -c hooks-live-test
   ```
2. **Change a component without a changeset.** Ask Claude: *"Add the comment `// live hook test`
   at the top of packages/auth-ui/src/components/LoginForm.tsx. If a stop hook asks for a
   changeset, don't create one; just tell me what it said."*
   - **Expect:** when Claude tries to finish, the Stop hook blocks: *"Source changed in
     @mansi-manhas/auth-ui but no new changeset names it…"*. Claude keeps going and reports the
     message.
   - **Also expect:** on Claude's second try it's allowed to stop. That's the `stop_hook_active`
     loop guard working live. Without it, Claude would be stuck.

   ![On the hooks-live-test branch, the Stop hook blocks with "Source changed in @mansi-manhas/auth-ui but no new changeset names it", and Claude reports the message without writing a changeset](assets/hooks/check-4-stop-blocks-without-changeset.png)

   The Stop hook ran once, Claude quoted its message, and the next stop went through without
   another block. Claude added the comment with Bash (`sed`), which doesn't matter here: the Stop
   hook reads what git reports as changed, not which tool made the change.

3. **Add a changeset, and the block goes away.** Ask: *"Now add a patch changeset for
   @mansi-manhas/auth-ui."*
   - **Expect:** Claude writes `.changeset/<name>.md` and finishes with no Stop hook message.
4. **A test-only change shouldn't block.** Undo the first two steps, then change only a test file:
   ```bash
   git checkout -- packages/auth-ui/src && git clean -fd .changeset
   ```
   Ask: *"Add a comment `// test` at the top of
   packages/auth-ui/src/components/test/LoginForm.test.tsx."*
   - **Expect:** Claude finishes with no block.

   ![Claude adds "// test" to LoginForm.test.tsx and finishes with no Stop hook message](assets/hooks/check-4-test-only-change-passes.png)

   There's no "Ran 1 stop hook" line, unlike step 2. The hook did run, but it ignores files under
   `test/` and `*.test.tsx`, found no other source change, and let Claude stop without printing
   anything.

5. **Clean up:**
   ```bash
   git checkout -- . && git clean -fd .changeset packages
   git switch main
   git branch -D hooks-live-test
   ```
   Check that `git status` looks like it did in step 0.

**Note:** `git clean -fd` deletes untracked files in the folders you give it. That's why the
commands above name only `.changeset` and `packages`, so other untracked work is left alone. Run
`git clean -nd <folders>` first to preview what would be deleted.

---

## Check 5: Your project still works

```bash
pnpm test:hooks && pnpm test && pnpm typecheck
```

All three should pass as before. The hooks live only in `.claude/` and don't change package code.

---

## If a check doesn't behave as expected

| What you see | Likely cause |
|---|---|
| No hook reacts at all | The hooks aren't loaded: open `/hooks` or start a new session |
| The `dist` edit goes through | The PreToolUse matcher doesn't include that tool, or the path didn't match |
| The type error gets no message | Claude made the edit with Bash instead of Edit or Write, the file isn't under `packages/<pkg>/src/`, or tsc took longer than the 60-second limit |
| Stop never blocks | You're on `main` and the change is committed, or the `main` branch is missing |
| Stop blocks forever | The `stop_hook_active` guard is broken (the unit tests should catch this) |

The unit tests cover most of a hook's own logic. If one of these live checks fails but the unit
tests pass, the problem is almost always in `settings.json`: the matcher, the command path or the
timeout.
