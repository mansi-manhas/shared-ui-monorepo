# Understanding the `/sandbox` command

`/sandbox` is a built-in Claude Code command, not a skill in this repo.

## What the sandbox is

When Claude runs a shell command (the Bash tool), Claude Code can wrap that command in an OS-level sandbox. On macOS that's **Seatbelt**, and on Linux it's **bubblewrap**. The sandbox applies to each command separately and limits what it can touch:

- **Filesystem writes:** only allowed in certain places, mainly the project folder, a temp directory, and a few log paths. Everything else is read-only to the command.
- **Filesystem reads:** mostly allowed, but some paths are blocked. For example, every `.env` / `.env.*` file can be made unreadable.
- **Network:** traffic goes through a filtering proxy, so only approved domains are reachable.
- **Processes and apps:** a sandboxed command can't open apps (`open`, `osascript`) or see processes it didn't start.

The point is safety with fewer prompts. A command that can only write inside the repo and can't reach random hosts can't do much damage. That's why Claude Code can run sandboxed commands without asking each time.

In this monorepo's sessions, writes go to `.` (the monorepo) and `$TMPDIR`, `.env` files can't be read, and protected files like `.claude/settings.json` and `.claude/skills` can't be written even though they're inside the repo.

## What `/sandbox` does

Type `/sandbox` at the prompt to open an interactive menu where you can:

1. **Turn sandboxing on or off.**
2. **Pick a mode:**
   - *Auto-allow:* sandboxed commands run without permission prompts, and only commands that need to leave the sandbox ask you.
   - *Regular permissions:* the sandbox stays on, but you still get the normal permission prompts.
3. **See the current restrictions:** which paths and domains are allowed or denied.
4. **Check dependencies:** mainly useful on Linux, where bubblewrap has to be installed.

## Configuring it in settings

The menu covers the basics. For finer control, edit `settings.json` (user-level `~/.claude/settings.json` or project-level `.claude/settings.json`) under a `"sandbox"` key:

```json
{
  "sandbox": {
    "enabled": true,
    "autoAllowBashIfSandboxed": true,
    "excludedCommands": ["docker"],
    "network": {
      "allowLocalBinding": true
    }
  }
}
```

- `excludedCommands`: commands that always run outside the sandbox, for tools that can't work inside it.
- `network.allowLocalBinding`: lets commands listen on local ports. You'd need this if, say, a sandboxed `pnpm dev:demo` failed to bind port 5173 with "Operation not permitted".
- File access follows your permission rules (`Read(...)` / `Edit(...)` allow and deny entries). Network access follows the allowed domains.

## When it matters in practice

- If a command fails with **"Operation not permitted"**, or with a connection blocked by the proxy, the sandbox is usually the cause. Claude can retry that one command outside the sandbox, and the retry goes through the normal permission prompt.
- If the same thing keeps getting blocked, use `/sandbox` or settings to allow it permanently.
- Don't add sensitive paths like `~/.ssh`, `~/.zshrc` or credential files to the allowlist. Those blocks are there on purpose.

## Try it

- Type `/sandbox` to see the current session's settings.
- Ask Claude to run a command like `touch ~/test.txt`, which is outside the allowed write paths, and watch it get blocked.
