# Understanding Hooks

Source: https://code.claude.com/docs/en/hooks (checked 2026-12-02).

## What a hook is

A hook is a command that Claude Code runs on its own when a specific event happens, such as "before a tool runs" or "when Claude finishes replying".

- Claude Code (the harness) runs hooks, not Claude. Claude can't skip them or forget them. It only sees what they return.
- A hook gets details about the event as JSON on stdin.
- It answers with its exit code, and optionally with JSON on stdout.
- Use hooks for rules that must always hold. CLAUDE.md is only advice that Claude may forget.

## Where hooks live

| File | Applies to |
| --- | --- |
| `~/.claude/settings.json` | all your projects |
| `.claude/settings.json` | this project, committed, so shared with everyone |
| `.claude/settings.local.json` | this project, just you (not committed) |
| plugin `hooks/hooks.json` | wherever the plugin is installed |
| `hooks:` in a skill's or subagent's frontmatter | only while that skill or subagent is active |

Hooks from all these places are combined. Run `/hooks` inside Claude Code to see what is registered.

## Shape of a hook in settings.json

```json
{
  "hooks": {
    "<EventName>": [
      {
        "matcher": "<which ones>",
        "hooks": [
          { "type": "command", "command": "node \"$CLAUDE_PROJECT_DIR/.claude/hooks/my-hook.mjs\"", "timeout": 30 }
        ]
      }
    ]
  }
}
```

- **The event name** (the key) decides **when** the hook runs.
- **`matcher`** narrows down **which** occurrences of that event trigger it. For tool events it is the tool name, e.g. `"Edit|Write"`.
  - `"*"`, `""` or leaving it out matches everything.
  - Names separated by `|` or `,` are exact matches.
  - Anything with other characters is treated as a regex, e.g. `"Edit.*"`.
  - MCP tools are named `mcp__<server>__<tool>`. To match every tool on a server, use `"mcp__memory__.*"`.
- **`if`** (optional) filters further with a permission rule, e.g. `"Bash(git commit *)"`. It only works on tool events.
- **`timeout`** is in seconds. The default is 600.

## Hook types

| `type` | What it does |
| --- | --- |
| `command` | Runs a shell command or script. This is the most common type. |
| `http` | POSTs the event JSON to a URL. |
| `mcp_tool` | Calls a tool on an MCP server. |
| `prompt` | Asks an LLM once for a yes/no decision. It returns `{"ok": true/false, "reason": "..."}`. |
| `agent` | Experimental. Runs a subagent (Read/Grep/Glob) that decides. Same reply shape as `prompt`. |

## All events

"Can block" means the hook can stop the action or force Claude to keep going.

| Event | When it runs | Matcher matches | Can block? |
| --- | --- | --- | --- |
| `SessionStart` | session starts or resumes | `startup`, `resume`, `clear`, `compact`, `fork` | No |
| `Setup` | run with `--init-only`, or with `--init` / `--maintenance` in `-p` mode | `init`, `maintenance` | No |
| `UserPromptSubmit` | you send a prompt, before Claude sees it | none | Yes |
| `UserPromptExpansion` | a slash command expands into a prompt | command name | Yes |
| `PreSkillShellCommand` | before a skill's built-in shell command runs | `Bash`, `PowerShell` | Yes |
| `PreToolUse` | before a tool runs | tool name | Yes |
| `PermissionRequest` | a permission prompt is about to show | tool name | Yes, through its decision JSON, not exit 2 |
| `PermissionDenied` | auto mode denied a tool call | tool name | No (can let Claude retry) |
| `PostToolUse` | after a tool succeeds | tool name | No (can send feedback to Claude) |
| `PostToolUseFailure` | after a tool fails | tool name | No |
| `PostToolBatch` | after a batch of parallel tool calls finishes | none | Yes |
| `Notification` | Claude Code sends a notification | type, e.g. `permission_prompt`, `idle_prompt` | No |
| `MessageDisplay` | while Claude's text is shown | none | No (can change the displayed text) |
| `SubagentStart` | a subagent starts | agent type | No |
| `SubagentStop` | a subagent finishes | agent type | Yes |
| `TaskCreated` | a task is created | none | Yes |
| `TaskCompleted` | a task is marked done | none | Yes |
| `Stop` | Claude finishes its reply | none | Yes (Claude keeps going) |
| `StopFailure` | a turn ends because of an API error | error type, e.g. `rate_limit` | No |
| `TeammateIdle` | an agent-team teammate is about to go idle | none | Yes |
| `InstructionsLoaded` | CLAUDE.md or `.claude/rules/*.md` is loaded | load reason | No |
| `ConfigChange` | a settings file changes during the session | which settings file | Yes |
| `CwdChanged` | the working directory changes | none | No |
| `DirectoryAdded` | a directory is added (`/add-dir`) | how it was added | No |
| `FileChanged` | a watched file changes on disk | file names, e.g. `.envrc` | No |
| `WorktreeCreate` | a git worktree is being created | none | Yes |
| `WorktreeRemove` | a git worktree is being removed | none | Yes |
| `PreCompact` | before the context is compacted | `manual`, `auto` | Yes |
| `PostCompact` | after compaction | `manual`, `auto` | No |
| `PreModelSwitch` | before the model changes | model name | Yes |
| `PostModelSwitch` | after the model changes | model name | No |
| `Elicitation` | an MCP server asks you for input | MCP server name | Yes |
| `ElicitationResult` | after you answer that request | MCP server name | Yes |
| `SessionEnd` | the session ends | end reason, e.g. `clear`, `logout` | No (about 1.5 s to run) |

## Hooks in this repo (`.claude/hooks/`)

| Script | Event + matcher | What it does |
| --- | --- | --- |
| `guard-paths.mjs` | `PreToolUse` on `Edit\|Write\|MultiEdit\|NotebookEdit\|Read\|Bash` | Denies edits to `packages/*/dist/**` and `CHANGELOG.md`. Denies reading or editing `.env` / `.env.*`. |
| `typecheck-on-edit.mjs` | `PostToolUse` on `Edit\|Write\|MultiEdit` | Runs `tsc --noEmit` for the package whose `src/` was edited. Sends errors to Claude and a one-line notice to you. |
| `require-changeset.mjs` | `Stop` | If a published package's `src/` changed and no new changeset names it, Claude has to add one. |
| `session-context.mjs` | `SessionStart` on `startup\|resume\|clear` | Prints `git status` and the pending changesets into Claude's context. |

Other common ideas:
- `PostToolUse` on `Edit|Write`: run Prettier on the edited file.
- `Notification` on `idle_prompt`: show a desktop notification when Claude is waiting for you.
- `UserPromptSubmit`: block prompts that contain secrets.
- `PreToolUse` on `Bash` with `"if": "Bash(git push *)"`: block pushes to `main`.

## Making your own hook

1. **Pick the event** for *when* it should run, using the table above.
2. **Pick the matcher** (and `if` if needed) for *which* occurrences of that event.
3. **Write the script.** Read the JSON from stdin, decide what to do, and exit with the right code (next section).
4. **Register it** under that event's key in a settings file.
5. **Reload** with `/hooks` or a new session, then test it by piping sample JSON in, e.g.
   `echo '{"tool_name":"Edit","tool_input":{"file_path":"x/dist/a.js"}}' | node .claude/hooks/guard-paths.mjs`

Fields every event sends on stdin: `session_id`, `transcript_path`, `cwd` and `hook_event_name`. Each event adds its own fields, such as `tool_name` / `tool_input` for tool events, `prompt` for UserPromptSubmit, or `stop_hook_active` for Stop.

### Custom events

**You can't create your own event names.** Claude Code only fires the events in the table. A key like `"BeforeCommit"` in settings is never triggered.

To react to something that isn't an event, attach to the closest built-in event and narrow it down:

| You want "on X" | Do this |
| --- | --- |
| on `git commit` | `PreToolUse`, matcher `Bash`, `"if": "Bash(git commit *)"` |
| on editing a particular folder | `PreToolUse` or `PostToolUse` on `Edit\|Write`, then check `tool_input.file_path` in the script and exit 0 when it doesn't match |
| on a particular MCP tool | matcher `mcp__<server>__<tool>` |
| on a file changing on disk | `FileChanged` with the file name as matcher (return `watchPaths` from `SessionStart` to watch more files) |
| on a particular subagent finishing | `SubagentStop` with the agent type as matcher |
| only while a skill is running | put the hook in that skill's frontmatter under `hooks:` |
| on demand, by hand | not a hook: make a skill or slash command that runs your script |

So the event is a coarse trigger, and the matcher, `if` and the checks in your script turn it into your own "custom event".

## Exit codes

| Exit code | Meaning | What happens | Use it when |
| --- | --- | --- | --- |
| `0` | OK | The action goes ahead. If stdout is a single JSON object, it is read as instructions (below). On `SessionStart` and `UserPromptSubmit`, plain stdout is added to Claude's context. stderr is ignored. | Almost always. Use it for "all good", and also when you want to block with JSON, which gives you more control. |
| `2` | Block | stderr is the reason. On events that can block, the action is stopped (or, for Stop, Claude keeps going) and Claude reads stderr. On `PostToolUse`, Claude sees stderr but nothing is undone. On `SessionStart`, only you see an error notice. | Quick blocking without writing JSON: `echo "reason" >&2; exit 2`. |
| anything else (e.g. `1`) | Hook failed | **Does not block.** The action goes ahead and you see a "hook error" notice. | Your script crashed. Don't use exit 1 to block; it won't. |

### JSON output (with exit 0)

| Field | Effect |
| --- | --- |
| `"decision": "block"` + `"reason"` | Blocks or sends feedback. On `Stop`, Claude keeps going with `reason` as its next instruction. On `PostToolUse`, `reason` goes to Claude. |
| `"systemMessage"` | A warning shown to you in the terminal (not to Claude). |
| `"continue": false` + `"stopReason"` | Stops Claude completely after this hook. |
| `hookSpecificOutput.permissionDecision` | `PreToolUse` only: `"allow"`, `"deny"`, `"ask"` or `"defer"`. Add `permissionDecisionReason`. |
| `hookSpecificOutput.updatedInput` | `PreToolUse`: rewrites the tool's input before it runs. |
| `hookSpecificOutput.additionalContext` | Adds text to Claude's context (many events support it). |

`hookSpecificOutput` must include `"hookEventName": "<Event>"`.

### Which to choose

- **Allow, do nothing:** exit 0, no output.
- **Simple block:** exit 2 with the reason on stderr.
- **Block with control** (deny vs ask, rewrite input, also tell the user): exit 0 with JSON. All four hooks in this repo do this.
- **A Stop hook that blocks:** always check `stop_hook_active` and exit 0 if it is true, or Claude could loop. Claude Code also caps forced continuations at 8.
