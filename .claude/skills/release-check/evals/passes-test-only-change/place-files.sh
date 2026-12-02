#!/usr/bin/env bash
# Commits a test-only change to navigation-ui on a branch off main, with no changeset,
# so `pnpm changeset status --since=main` fails even though nothing shipped changed.
set -eu
here="$(dirname "$0")"

# changeset status diffs against `main` (.changeset/config.json baseBranch). CI checkouts
# can be detached with no local main, so pin it to the current commit if it's missing.
# Branch from HEAD, not main, so the skill under test is the checked-out version.
git show-ref --verify --quiet refs/heads/main || git branch main HEAD
# Unique name: worktrees share branch names, and a case runs several times.
git checkout -q -b "eval/navigation-ui-tests-$(date +%s)-$$"

cp -R "$here/files/." .

# Edit package.json as text, not JSON.stringify, so the diff touches only scripts and
# devDependencies (re-serializing would reflow `"files": ["dist"]` and muddy the case).
node -e '
  const fs = require("fs");
  const p = "packages/navigation-ui/package.json";
  let s = fs.readFileSync(p, "utf8");
  const edit = (from, to) => {
    if (!s.includes(from)) throw new Error("scaffold: anchor not found: " + from);
    s = s.replace(from, to);
  };
  edit(`"typecheck": "tsc --noEmit"`, `"typecheck": "tsc --noEmit",\n    "test": "vitest run"`);
  edit(`"typescript": "^5.4.2"\n  }`,
       `"typescript": "^5.4.2",\n    "vitest": "^3.0.0",\n    "@testing-library/react": "^16.0.0",\n    "jsdom": "^25.0.0"\n  }`);
  JSON.parse(s);
  fs.writeFileSync(p, s);
'

git add packages/navigation-ui
git -c user.name="eval" -c user.email="eval@example.invalid" \
  commit -q -m "test(navigation-ui): add Tabs tests"
