#!/usr/bin/env bash
# Warn (do not auto-run anything) when ecosystem.config.cjs has changed
# in the recent git update. Invoked from husky post-checkout / post-merge
# hooks. The user must reload pm2 themselves — this is intentional so the
# hook never silently restarts shared background processes.
#
# Usage: scripts/bridge/reload-pm2-if-needed.sh <old_ref> <new_ref>

set -euo pipefail

OLD_REF="${1:-}"
NEW_REF="${2:-HEAD}"
CONFIG="ecosystem.config.cjs"
NULL_SHA="0000000000000000000000000000000000000000"

# Fresh clone, initial checkout, or missing reflog entry — nothing to compare.
[ -z "$OLD_REF" ] && exit 0
[ "$OLD_REF" = "$NULL_SHA" ] && exit 0
[ "$OLD_REF" = "$NEW_REF" ] && exit 0

git rev-parse --verify --quiet "${OLD_REF}^{commit}" >/dev/null 2>&1 || exit 0
git rev-parse --verify --quiet "${NEW_REF}^{commit}" >/dev/null 2>&1 || exit 0

# `|| true` keeps us alive under `pipefail` when grep finds nothing.
CHANGED=$(git diff --name-only "$OLD_REF" "$NEW_REF" -- "$CONFIG" 2>/dev/null || true)
[ -n "$CHANGED" ] || exit 0

cat <<'WARN'

┌────────────────────────────────────────────────────────────────────┐
│  ⚠  ecosystem.config.cjs CHANGED — pm2 processes are now STALE.    │
│                                                                    │
│  The running pm2 processes still hold the OLD script path / args.  │
│  Nightly review-agent runs will fail silently until you reload.    │
│                                                                    │
│  For most edits:                                                   │
│    pm2 reload ecosystem.config.cjs                                 │
│                                                                    │
│  If script path or args changed (reload won't pick those up):      │
│    pm2 delete review-agent-daily review-agent-weekly               │
│    pm2 start ecosystem.config.cjs \                                │
│        --only review-agent-daily,review-agent-weekly               │
│    pm2 save                                                        │
└────────────────────────────────────────────────────────────────────┘

WARN
