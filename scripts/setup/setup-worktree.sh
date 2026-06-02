#!/usr/bin/env bash
# scripts/setup/setup-worktree.sh
#
# Bootstrap a freshly-created git worktree with the gitignored
# config files it needs to actually run the app.
#
# `git worktree add` only copies tracked files. Anything in .gitignore
# (most notably `.env`, which carries VITE_BRIDGE_TOKEN) is not copied.
# Without `.env`, the dev server starts but state-exporter pushes to
# the bridge return 401 Unauthorized, the UI silently desyncs from
# the bridge, and the next person spends 20 minutes wondering why.
#
# Run this script from inside the new worktree immediately after
# `git worktree add`. It's idempotent — safe to re-run.
#
# Usage:
#   cd .worktrees/<branch>
#   ../../scripts/setup/setup-worktree.sh
set -euo pipefail

# Resolve the main repo root (the worktree shares its .git via a
# pointer; --git-common-dir gives us the original .git directory).
GIT_COMMON_DIR="$(git rev-parse --git-common-dir)"
MAIN_REPO_ROOT="$(cd "$GIT_COMMON_DIR/.." && pwd)"
WORKTREE_ROOT="$(git rev-parse --show-toplevel)"

if [ "$MAIN_REPO_ROOT" = "$WORKTREE_ROOT" ]; then
  echo "setup-worktree: you're in the main repo, not a worktree — nothing to do."
  exit 0
fi

echo "setup-worktree: main repo  = $MAIN_REPO_ROOT"
echo "setup-worktree: worktree   = $WORKTREE_ROOT"

# Files to symlink from the main repo. Add to this list if you have
# more gitignored config that the app needs at runtime.
FILES_TO_LINK=(
  ".env"
)

for file in "${FILES_TO_LINK[@]}"; do
  src="$MAIN_REPO_ROOT/$file"
  dest="$WORKTREE_ROOT/$file"

  if [ ! -e "$src" ]; then
    echo "setup-worktree: SKIP $file — not present in main repo"
    continue
  fi

  if [ -L "$dest" ]; then
    existing_target="$(readlink "$dest")"
    if [ "$existing_target" = "$src" ]; then
      echo "setup-worktree: OK   $file already linked"
      continue
    fi
    echo "setup-worktree: REPLACE $file (was → $existing_target)"
    rm "$dest"
  elif [ -e "$dest" ]; then
    echo "setup-worktree: SKIP $file — destination exists and is not a symlink, refusing to overwrite"
    continue
  fi

  ln -s "$src" "$dest"
  echo "setup-worktree: LINK $file → $src"
done

echo "setup-worktree: done."
