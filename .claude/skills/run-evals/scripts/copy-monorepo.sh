#!/usr/bin/env bash
# Copies the monorepo this skill lives in into the eval's working directory, so the
# agent works on the real repo instead of an empty folder. Sources come from the
# checkout holding this script (minus build output, git internals, other worktrees and
# eval results); node_modules are cloned from the main checkout, then topped up by pnpm install.
# A baseline commit lets the agent and graders diff against the starting state.
set -eu
here="$(cd "$(dirname "$0")" && pwd)"
root="$(git -C "$here" rev-parse --show-toplevel)"
main="$(cd "$(git -C "$here" rev-parse --git-common-dir)/.." && pwd)"

if [ ! -f package.json ]; then
  rsync -a \
    --exclude '.git' --exclude 'node_modules' --exclude 'dist' \
    --exclude '.claude/worktrees' --exclude '.claude/eval-scaffold' \
    --exclude 'evals/results' --exclude '.env' --exclude '.env.*' \
    "$root/" ./
fi

# pnpm's node_modules use relative symlinks, so a copy (APFS clone where possible) works.
if [ ! -d node_modules ]; then
  [ -d "$main/node_modules" ] || { echo "scaffold: run pnpm install in $main first" >&2; exit 1; }
  cp -Rc "$main/node_modules" ./ 2>/dev/null || cp -R "$main/node_modules" ./
  for d in "$main"/packages/*/node_modules; do
    pkg="$(basename "$(dirname "$d")")"
    [ -d "packages/$pkg" ] && { cp -Rc "$d" "packages/$pkg/" 2>/dev/null || cp -R "$d" "packages/$pkg/"; }
  done
fi
# Reconcile the cloned node_modules with the lockfile (fetches only what's missing).
pnpm install --frozen-lockfile --prefer-offline >/dev/null

# The eval agent runs with HOME set to the parent of its working directory
# (<tmp>/home/cwd). There, the corepack `pnpm` shim has no cached pnpm 12 and pnpm 12
# has no registry metadata to resolve its own version, and the agent can't reach the
# network, so `pnpm` crashes. Seed that HOME with the real user's caches (APFS clones).
real_home="$(eval echo "~$(id -un)")"
seed_home() {
  h="$1"
  [ -n "$h" ] && [ "$h" != "$real_home" ] && [ -d "$h" ] || return 0
  if [ -d "$real_home/.cache/node/corepack" ] && [ ! -d "$h/.cache/node/corepack" ]; then
    mkdir -p "$h/.cache/node"
    cp -Rc "$real_home/.cache/node/corepack" "$h/.cache/node/" 2>/dev/null || cp -R "$real_home/.cache/node/corepack" "$h/.cache/node/"
  fi
  if [ -d "$real_home/Library/Caches/pnpm" ] && [ ! -d "$h/Library/Caches/pnpm" ]; then
    mkdir -p "$h/Library/Caches"
    cp -Rc "$real_home/Library/Caches/pnpm" "$h/Library/Caches/" 2>/dev/null || cp -R "$real_home/Library/Caches/pnpm" "$h/Library/Caches/"
  fi
  # The eval sandbox can't read the user's real home, where the nvm/corepack `pnpm`
  # shim lives ("Cannot find module .../bin/pnpm"). Put a pnpm copy inside the eval HOME
  # with a wrapper in $HOME/.local/bin: the user's zshrc (read via ZDOTDIR, so profile
  # files in the eval HOME are ignored) puts $HOME/.local/bin on PATH ahead of nvm.
  pm="$(node -p 'require("./package.json").packageManager.split("@")[1].split("+")[0]')"
  src="$real_home/.cache/node/corepack/v1/pnpm/$pm"
  if [ -f "$src/bin/pnpm.mjs" ] && [ ! -x "$h/.local/bin/pnpm" ]; then
    mkdir -p "$h/.local/bin" "$h/.eval-tools"
    cp -Rc "$src" "$h/.eval-tools/pnpm" 2>/dev/null || cp -R "$src" "$h/.eval-tools/pnpm"
    printf '#!/bin/sh\nexec node "%s/.eval-tools/pnpm/bin/pnpm.mjs" "$@"\n' "$h" > "$h/.local/bin/pnpm"
    chmod +x "$h/.local/bin/pnpm"
  fi
}
seed_home "${HOME:-}"
[ "$(basename "$PWD")" = cwd ] && seed_home "$(dirname "$PWD")"

if [ ! -d .git ]; then
  git init -q -b main
  git add -A
  git -c user.name="eval" -c user.email="eval@example.invalid" commit -q -m "baseline"
fi
