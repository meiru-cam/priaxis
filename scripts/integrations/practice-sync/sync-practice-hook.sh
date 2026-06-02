#!/bin/bash
# Wrapper for sync-practice-progress.mjs called from a Claude Code Stop hook.
# - Runs sync in the background so the hook returns immediately
# - All output goes to ~/.claude/logs/practice-sync.log
# - Always exits 0 so a sync failure never blocks Claude

LOG="$HOME/.claude/logs/practice-sync.log"
SYNC="$HOME/Downloads/earth-online-game/scripts/integrations/practice-sync/sync-practice-progress.js"

mkdir -p "$(dirname "$LOG")"

{
  echo ""
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] hook fired"
  node "$SYNC"
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] done (exit=$?)"
} >> "$LOG" 2>&1 &

disown
exit 0
