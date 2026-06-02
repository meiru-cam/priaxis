# Auto-Start at Login

The app comes back online automatically after every macOS login. Two pieces make this work:

1. A user **LaunchAgent** that runs `pm2 resurrect` at login.
2. The **PM2 dump** (`~/.pm2/dump.pm2`), a snapshot of which processes were running last time you ran `pm2 save`.

`pm2 resurrect` restores exactly the snapshot — no more, no less. If a process wasn't online when you saved, it won't come back.

## What auto-starts

| Process | Port | Why it stays up |
| --- | --- | --- |
| `obsidian-bridge` | 3002 | `autorestart: true` in `ecosystem.config.cjs` |
| `priaxis-dev` | 3001 | `autorestart: true` (Vite dev server with HMR) |
| `ollama` | 11434 | `autorestart: true` (local embeddings for the Memory System) |

Cron-driven agents are **intentionally** stopped between firings — they have `autorestart: false` and re-spawn on their cron schedule:

- `review-agent-daily` — 20:00 daily
- `review-agent-weekly` — 21:00 Sundays
- `forecast-board-agent` — 06:00 daily
- `affirmation-fetcher` — 10:00 daily
- `memory-build-agent` — nightly case-bank rebuild

## Files involved

| Path | Role |
| --- | --- |
| `~/Library/LaunchAgents/com.earthonline.pm2.plist` | LaunchAgent that runs `pm2 resurrect` at login |
| `~/.pm2/dump.pm2` | Saved process list — what `resurrect` reads |
| `ecosystem.config.cjs` | Process definitions (script, args, autorestart, cron) |
| `logs/pm2-launch.log` | Output of the LaunchAgent's `pm2 resurrect` call |

## Updating what auto-starts

Whenever you want a different set of processes to come back at the next login, change the running state and **re-save**:

```bash
pm2 start <name>       # or stop / restart / delete
pm2 save               # rewrite ~/.pm2/dump.pm2 with the current state
```

Without `pm2 save`, the next `pm2 resurrect` restores the *previous* snapshot — which is the most common reason something "stopped auto-starting."

## Troubleshooting

### A process I expected to be online is stopped

1. `pm2 list` — confirm current state.
2. `tail logs/pm2-launch.log` — see what `resurrect` did at last login.
3. `pm2 start <name> && pm2 save` — bring it up and snapshot.

If the process keeps crashing on its own, check its individual log file in `logs/` (e.g. `dev-error.log` for `priaxis-dev`). PM2 will eventually mark a process stopped after enough restart failures.

### The LaunchAgent never fires

```bash
launchctl list | grep earthonline                              # should list com.earthonline.pm2
launchctl print gui/$(id -u)/com.earthonline.pm2               # last exit code, paths, env
```

If it's missing, re-register it:

```bash
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.earthonline.pm2.plist
```

The plist hardcodes the Node binary path (`~/.nvm/versions/node/v22.17.0/bin/`). If you upgrade Node via nvm, update both the `ProgramArguments` and the `PATH` env var in the plist, then bootstrap it again.

## History

A second LaunchAgent, `com.earthonline.syncserver`, used to run a top-level `server.js` — the Express backend for the pre-React HTML version of the app (Pomodoro via Raycast/AppleScript, AI proxy, static serving). The React refactor (commit `fcb9fe4`, 2026-01-20) moved that backend to `archive/html-version/server.js` and split its responsibilities across the PM2 stack (Vite for static, `obsidian-bridge` for state). The LaunchAgent was deleted on 2026-05-14 after silently failing every login with `MODULE_NOT_FOUND` since the refactor.
