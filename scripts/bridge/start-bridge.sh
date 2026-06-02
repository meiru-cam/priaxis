#!/bin/bash
# start-bridge.sh — Start MCP bridge with Claude SDK auth support
#
# Uses tmux to keep the bridge in a real terminal session, which is
# required for the Claude Agent SDK's OAuth token access on macOS.
# pm2/launchd lose access to the macOS login session credentials.
#
# Usage (run from the project root):
#   ./scripts/bridge/start-bridge.sh          # start (or restart)
#   ./scripts/bridge/start-bridge.sh stop     # stop
#   ./scripts/bridge/start-bridge.sh status   # check status
#   ./scripts/bridge/start-bridge.sh logs     # attach to see logs (Ctrl+B D to detach)

set -euo pipefail

SESSION="earth-bridge"
# Script lives at scripts/bridge/, so two levels up = project root.
PROJECT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"

if ! command -v tmux &> /dev/null; then
    echo "tmux not found. Install with: brew install tmux"
    exit 1
fi

do_start() {
    # Kill existing session if any
    tmux kill-session -t "$SESSION" 2>/dev/null || true
    sleep 0.5

    # Start in detached tmux session
    tmux new-session -d -s "$SESSION" -c "$PROJECT_DIR" \
        "node scripts/bridge/mcp-bridge.js 2>&1 | tee -a logs/bridge-tmux.log"

    echo "Bridge started in tmux session '$SESSION'"
    echo "Waiting for bridge to boot..."
    sleep 5

    if curl -sf http://localhost:3002/ > /dev/null 2>&1; then
        echo "Health check: OK"

        # Quick Claude SDK test
        local TOKEN
        TOKEN=$(grep '^BRIDGE_TOKEN=' "$PROJECT_DIR/.env" | cut -d= -f2)
        local RESULT
        RESULT=$(curl -sf -X POST http://localhost:3002/ai/claude/query \
            -H "Content-Type: application/json" \
            -H "x-bridge-token: $TOKEN" \
            -d '{"messages":[{"role":"user","content":"Say ok"}],"model":"sonnet"}' 2>&1 | head -1)

        if echo "$RESULT" | grep -q '"text"'; then
            echo "Claude SDK: OK"
        else
            echo "Claude SDK: FAILED — $(echo "$RESULT" | head -c 100)"
            echo "You may need to run: claude /login"
        fi
    else
        echo "Health check: FAILED — check logs with: $0 logs"
    fi
}

do_stop() {
    tmux kill-session -t "$SESSION" 2>/dev/null && echo "Bridge stopped" || echo "Bridge was not running"
}

do_status() {
    if tmux has-session -t "$SESSION" 2>/dev/null; then
        echo "Bridge is running (tmux session: $SESSION)"
        curl -sf http://localhost:3002/ > /dev/null 2>&1 && echo "HTTP: OK" || echo "HTTP: not responding"
    else
        echo "Bridge is not running"
    fi
}

do_logs() {
    if tmux has-session -t "$SESSION" 2>/dev/null; then
        echo "Attaching to tmux session. Press Ctrl+B then D to detach."
        sleep 1
        tmux attach-session -t "$SESSION"
    else
        echo "Bridge is not running. Showing last log:"
        tail -30 "$PROJECT_DIR/logs/bridge-tmux.log" 2>/dev/null || echo "No log file found"
    fi
}

case "${1:-start}" in
    start|restart) do_start ;;
    stop)          do_stop ;;
    status)        do_status ;;
    logs)          do_logs ;;
    *)             echo "Usage: $0 {start|stop|restart|status|logs}"; exit 1 ;;
esac
