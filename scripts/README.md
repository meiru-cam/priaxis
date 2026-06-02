# Scripts

Operational scripts for Priaxis. Most assume the bridge is running on port 3002 (`./scripts/bridge/start-bridge.sh` or `pm2 start ecosystem.config.cjs --only obsidian-bridge`) and the web app is open in a browser.

Run paths below are relative to the project root.

## How the bridge gets its state

`priaxis_overview` and the other `priaxis_*` MCP tools do **not** read directly from the running web app. They read from an in-memory snapshot the bridge holds (`gameState`), which is populated by the web app pushing to `POST /api/state/push` via `src/services/state-exporter.ts`.

The exporter pushes:

- **Once at startup**, when `startStateExporter()` is called from the running web app.
- **Every 5 minutes** on a fixed interval (`PUSH_INTERVAL` in `state-exporter.ts`).
- **30 seconds after a meaningful change** (debounced via `PUSH_DEBOUNCE`), where "meaningful" means `activeSeasons` or `mainQuests` changed in the game store, or `healthMetrics.overallStatus` changed in the planner store.

Practical implications:

- **The bridge can lag the running app by up to ~5 min** for changes that don't trigger the meaningful-change subscription (e.g. editing a chapter description, completing a task without finishing its quest). Reload the web app to force an immediate push, or hit the change inside an active quest/season subscription.
- **If the web app isn't open in a browser, the bridge serves stale state forever.** A bridge restart wipes the in-memory snapshot — `priaxis_overview` will return empty until the next push.
- **If `state-exporter.ts` keeps returning 401 Unauthorized**, the most likely cause is a missing or empty `VITE_BRIDGE_TOKEN`. Check `.env`. For new worktrees, run `./scripts/setup/setup-worktree.sh` to symlink `.env` from the main repo.
- **If the bridge is unreachable (port 3002 down, network error)**, the exporter silently swallows the failure and tries again on the next interval. There is no UI indicator. Check `pm2 status obsidian-bridge` if the MCP tools look out of date.

## Index

### Bridge & MCP servers

| Script | Purpose |
|---|---|
| `bridge/start-bridge.sh` | Start / stop / status the MCP bridge under tmux. tmux is required for Claude Agent SDK OAuth on macOS — pm2/launchd lose access to login session credentials. |
| `bridge/mcp-bridge.js` | Express server bridging the web app (SSE/HTTP) and local MCP servers (stdio). Listens on port 3002. |
| `bridge/priaxis-mcp.js` | MCP server exposing game data (seasons, quests, tasks, habits, rewards, journal, events, KG, memory search, and review drafts) as 37 native MCP tools. Calls bridge REST API. Chapters, weekly goals, recurring tasks, player/resources are **not** exposed as standalone tools — chapters were flattened, recurring tasks merged into habits in v1.9, and the RPG/resource layer was removed. |
| `vault/obsidian-mcp.js` | Minimal MCP server for local Obsidian vault file access. Communicates via stdio (JSON-RPC 2.0). |

### Game data CLI / agent tools

| Script | Purpose |
|---|---|
| `cli/priaxis-cli.js` | Agent-friendly CLI for reading and editing seasons, quests, tasks, habits, rewards, journal, and events. Fallback when MCP tools aren't available — see project `CLAUDE.md` for full command reference. **Note:** recurring-task, chapter, weekly-goal, player, and resource subcommands listed in older docs are no longer present. |
| `agents/review-agent.ts` | Scheduled review agent (run via `npx tsx`). Runs daily at 8pm or weekly Sunday 21:00. Collects data from the bridge, generates a review draft **via DeepSeek** (HTTP `POST /ai/deepseek/query` → `runAgent()`), reads the returned `traceId` and stamps it onto the pushed review draft (for a future verdict-join), pushes it back, sends a macOS notification. Migrated from Claude in Foundation B. |

### AI provider & LLM-call capture (`scripts/ai/`)

| Script | Purpose |
|---|---|
| `ai/deepseek-provider.js` | Pure DeepSeek chat call against the OpenAI-compatible `/chat/completions` endpoint. Env: `DEEPSEEK_API_KEY`, `DEEPSEEK_BASE_URL` (default `https://api.deepseek.com`), `DEEPSEEK_MODEL` (default `deepseek-chat`). |
| `ai/agent-loop.js` | `runAgent()` — hand-rolled tool-call loop; the single choke point for all agent LLM calls so every run is captured. Backs `POST /ai/deepseek/query`. |
| `ai/llm-capture.js` | `buildTrace()` / `appendTrace()` — writes the LLM-call corpus (one `LLMCallTrace` per agent run) to `runs/llm-calls/YYYY-MM/DD.jsonl`. |
| `ai/langfuse.js` | Optional Langfuse mirror. Complete no-op unless **both** `LANGFUSE_PUBLIC_KEY` and `LANGFUSE_SECRET_KEY` are set (`LANGFUSE_BASE_URL` optional). |

The LLM-call corpus lives at `runs/llm-calls/YYYY-MM/DD.jsonl` (append-only, monthly subdirs, permanent — not swept). It is the parallel sibling of `runs/events/`. A future verdict-join will pair each captured AI draft with the user's accept/edit/reject via the `traceId` stamped on the review draft.

### Practice → Priaxis sync (LLMs-from-scratch integration)

| Script | Purpose |
|---|---|
| `integrations/practice-sync/sync-practice-progress.js` | Reads practice progress from the `LLMs-from-scratch` project and updates Priaxis quests tagged `skill:leetcode|practice|study`. Idempotent — skips quests with no change. See [Practice Sync](#practice-sync) section below and [`docs/practice-sync.md`](../docs/practice-sync.md) for the full contract. |
| `integrations/practice-sync/sync-practice-hook.sh` | Wrapper invoked from a Claude Code `Stop` hook in `LLMs-from-scratch/.claude/settings.local.json`. Backgrounds the sync, redirects output to `~/.claude/logs/practice-sync.log`, always exits 0 so a sync failure never blocks Claude. |

### Maintenance

| Script | Purpose |
|---|---|
| `setup/check-public-ready.js` | Pre-publish guardrail. Scans tracked files for leaked secrets (Anthropic, OpenAI, Gemini key shapes and hardcoded env-var assignments) before going public. |

### Subdirectories

#### `analytics/` — Event Analytics Engine

Pure functions that turn `GameEvent` streams into daily/weekly aggregates consumed by the engine and orchestrator.

| File | Purpose |
|---|---|
| `daily-summary.ts` | `computeDailySummary(events, date)` — tasks completed/created, pomodoro minutes, category counts, quest progress deltas, streak data. |
| `weekly-rollup.ts` | `computeWeeklyRollup(summaries, weekStart, weekEnd)` — aggregates daily summaries and computes `WeeklyTrends` (completion velocity, dominant categories, etc.). |
| `types.ts` | `DailySummary`, `WeeklyRollup`, `WeeklyTrends`, `QuestProgressDelta`. |

> `scripts/engine/` was retired 2026-05-19. Its alive half (`personalization.ts`) moved to `scripts/harness/personalization.ts` (co-located with its only consumer, `harness/suggest.ts`). Its dead half (`game-master.ts` + epoch types) is preserved under `scripts/_archive/engine-pre-pivot/` — see that directory's README for what to do with it during the v2.0 rebuild. `LoreProfile` (used by `shared/bridge-client.ts` for season auto-titling) moved to `scripts/shared/types.ts` alongside the other script-side type mirrors.

#### `harness/` — Plan / Generate / Evaluate Pipeline

End-to-end harness that takes a feature request → spec → worktree implementation → automated review (code + browser + vision). Trajectory output feeds the training pipeline.

| File | Purpose |
|---|---|
| `run.ts` | CLI entry point. `npx tsx scripts/harness/run.ts "<feature request>"` — orchestrates planner → generator → evaluator with retry loop. |
| `config.ts` | Model selection per stage (currently planner=opus, generator=opus — see file for the canonical values; both Opus/Sonnet/Haiku and `max`/`medium`/`small` size aliases supported), retry limits, browser eval settings. |
| `planner.ts` | Planner stage — `prompt.txt` → structured `spec.md`. |
| `generator.ts` | Generator stage — implements the spec inside an isolated git worktree, commits, writes `generator-report-rN.md`. |
| `evaluator.ts` | Evaluator stage — reviews diff against spec, calls browser evaluator, writes `evaluation-rN.md`. |
| `browser-evaluator.ts` | Boots bridge + app, runs Playwright smoke / E2E / functional tests, captures screenshots, sends them to Claude vision for rubric scoring. |
| `smoke-tests.ts` | Route registry and test plan definitions. Defines *what* to test; `browser-evaluator` runs them. |
| `sandbox.ts` | Generates a realistic fake dataset (seasons, quests, tasks, habits) matching the Zustand `persist` shape. `npx tsx scripts/harness/sandbox.ts init`. |
| `suggest.ts` | KG-assisted feature suggestion entry point. Analyzes KG + game overview + trajectory history, proposes 3 features, captures human selection, optionally invokes the harness. |
| `trajectory.ts` | JSONL types and read/write helpers for proposal/outcome entries used by DPO/GRPO training. |
| `personalization.ts` | `computePreferredCategories`, `computeNeglectedAreas`, `buildPersonalizationContext` — derives accept/pass rates and balance shifts from trajectory data to bias `suggest.ts` proposals. Moved from `scripts/engine/` 2026-05-19. |
| `utils.ts` | Shared helpers — `runClaude`, `runNpmCheck`, `getGitDiff`, run-dir management. |
| `test-app.ts` | Standalone browser test runner — builds the app, boots preview, runs all Playwright tests against the **current** build (no bridge). |
| `test-thorough.ts` | Comprehensive existing-feature runner — full browser eval suite against the current codebase, optional `--sandbox` and `--visual` flags. |
| `backfill-retention.ts` | Backfills the 7-day `retention_7d` signal in trajectory entries by checking whether the harness branch was merged into main. |

**Browser-driver strategy.** The harness splits browser work by stage, matching each to the right tool rather than unifying on one:

- **Playwright (headless, direct API)** — `browser-evaluator.ts`, `test-app.ts`, `test-thorough.ts`. Drives the generator/evaluator inner loop against a sandbox worktree. Deterministic, parallelizable, safe to mutate, CI-suitable.
- **Bridge HTTP (read-only)** — `suggest.ts` reads real KG + overview state via `shared/bridge-client.ts` (`fetchKGNodes`, `fetchGameOverview`). No browser needed — the suggest phase only needs data, not rendered UI.
- **Claude-in-Chrome MCP (reserved, not currently used)** — for future dogfooding scripts that need to *see* the rendered UI and comment on visual regressions / UX quality, not just read the underlying data. If added, it goes in its own file (e.g. `dogfood.ts`); don't mix it into the evaluator inner loop.

Don't collapse these onto a single driver "for simplicity" — each tradeoff is load-bearing.

#### `orchestrator/` — Weekly Synthesis Agent

Claude Agent SDK orchestrator that runs Sundays at 8pm: reads game state + KG + Obsidian notes, proposes KG updates, writes a synthesis report.

| File | Purpose |
|---|---|
| `weekly-synthesis.ts` | Entry point. `npx tsx scripts/orchestrator/weekly-synthesis.ts [--dry-run]`. |
| `config.ts` | Model selection, Obsidian vault path, output directories (pulled from `shared/paths.ts`). |

#### `shared/` — Cross-subsystem Utilities

Single source of truth for paths, bridge HTTP client, JSONL helpers, and minimal script-side type aliases.

| File | Purpose |
|---|---|
| `bridge-client.ts` | Typed HTTP client for the bridge — `bridgeFetch`, `fetchGameOverview`, etc. Centralizes `BRIDGE_URL` and `BRIDGE_TOKEN`. |
| `jsonl.ts` | `readJsonlFile`, `readJsonlDir`, `appendJsonlEntry`, `writeJsonlFile`. Skips malformed lines. |
| `paths.ts` | `PROJECT_ROOT` + `PATHS` constants (runs dir, sandbox dir, trajectories, analytics, epochs). All other subsystems import from here. |
| `types.ts` | `ScriptKGNode`, `ScriptGameEvent` — minimal subsets of the canonical `src/` types, kept separate so scripts don't import from `src/`. |

#### `training/` — DPO / SFT Export Pipeline

Builds preference and instruction-tuning datasets from harness trajectories and council sessions, targeting small models like Qwen-3-4B/8B.

| File | Purpose |
|---|---|
| `export.ts` | Library + CLI. `buildDPOPairs` from trajectory JSONL, SFT examples from Council sessions. |
| `collect-council.ts` | Converts `CouncilSession` JSONL into `SFTExample`s (one per user→assistant pair, error responses filtered). |
| `extract-sessions.ts` | Parses Claude Code JSONL session files (`.claude/projects/<hash>/*.jsonl`) into `ConversationSession` objects. Strips command wrappers / system-reminders, extracts text blocks only, classifies by tag (coach/review/plan/priaxis-mcp/code). |
| `collect-sessions.ts` | Converts `ConversationSession[]` into `SFTExample[]` — one example per clean user→assistant turn, min-chars + error filters applied. |
| `build-coach-sft.ts` | CLI: `npx tsx scripts/training/build-coach-sft.ts` — scans the priaxis-project JSONL dir, extracts sessions, emits `training-data/coach-sft-v1.jsonl`. |
| `types.ts` | `DPOPair`, `SFTExample`, `CouncilSession`, `ConversationSession`, `ConversationMessage`, `SessionTag`, `ExportStats`. |

> **Run artifacts** are written to `<repo>/runs/` (repo root, gitignored), not to `scripts/runs/`. The canonical layout is defined in `shared/paths.ts` (`runsDir`, `trajectoriesDir`, `councilSessionsDir`, etc.). The bridge writes council session JSONLs there, and the harness pipeline writes timestamped per-run subdirs.

---

## Practice Sync

Auto-sync between practice progress in the `LLMs-from-scratch` project and Priaxis quests. **For the full contract, troubleshooting, and architecture diagram, see [`docs/practice-sync.md`](../docs/practice-sync.md).** This section is a quick reference.

### How it works

1. The user practices via Claude (`/leetcode`, `/practice`, `/study` skills) in `LLMs-from-scratch`. Progress lands in `~/.claude/projects/-Users-zhangmeiru-O-Documents-Projects-LLMs-from-scratch/memory/project_practice_progress.md`.
2. After every Claude response in that project, a `Stop` hook fires `integrations/practice-sync/sync-practice-hook.sh`.
3. The wrapper backgrounds `integrations/practice-sync/sync-practice-progress.js`, which reads the progress file and updates any active quest with a `skill:X` marker in its `context` field.

### Quest contract

Linked quests must have:

| Field | Required | Example |
|---|---|---|
| `context` | `skill:leetcode`, `skill:practice`, OR `skill:study` (exact match, case-sensitive) | `skill:leetcode\nfocus: arrays + DP` |
| `definitionOfDone` | Target counts as literal keywords | `- [ ] 150 medium problems solved\n- [ ] 50 hard problems solved` |

Recognized DoD keywords (case-insensitive):

- `N medium` — leetcode medium target
- `N hard` — leetcode hard target
- `N topic` — practice/study topic target

### Editing linked quests safely

- ✅ Free to do: rename, move between seasons, change description, mark complete, edit non-target text in DoD
- ⚠ Required: keep the `skill:X` tag in `context`; keep the count keywords in DoD verbatim
- ❌ Will break sync: removing/typoing the tag, dropping count keywords from DoD, changing the tag convention

### Manual run

```bash
node scripts/integrations/practice-sync/sync-practice-progress.js --dry-run --verbose
node scripts/integrations/practice-sync/sync-practice-progress.js            # actual sync
```

### Logs

```bash
tail -20 ~/.claude/logs/practice-sync.log
```
