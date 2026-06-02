# Features (live as of 2026-06-01)

What the app does today, grouped by tab. New to the codebase? Start here, then jump to `docs/tabs/<name>.md` for deeper detail and `docs/ARCHITECTURE.md` for the stores/services map.

## Hierarchy

```
Season (life phase, 3–12 months)
  └── Quest (project, 1 week – 3 months)
        └── Task (atomic action)
```

Progress propagates upward automatically (see `docs/progress-propagation.md`). The Chapter layer was flattened out of the live data model in May 2026; vestigial `chapterId` fields are slated for v2.0 cleanup.

## Tabs

| Route | Tab | What it does |
|---|---|---|
| `/daily` | Daily | Today's tasks, inline quick-add, Eisenhower / Effort×Impact / List views, inline pomodoro, habit strip, rewards strip, daily-success journal. |
| `/season` | Season | Story-map / card-grid / timeline views of life seasons. Quest creation, season wizard, season review, habit sticky strip, skill ticker, value/category filtering. |
| `/quest` | Quest | Standalone quest list page (also reachable from `/season`). |
| `/forecast` | Forecast | Metaculus-style probability board for habits/tasks/quests/seasons. Open / Resolved tabs, trajectory map (likelihood × horizon), KG right rail, calibration ring, and detail modal for user estimates/resolutions. Data sourced from `runs/forecasts/board.json` through the bridge. |
| `/reflection` | Reflection | 4-pane period switcher: Week / Month / Quarter / Year. Per-period summaries, day tiles, value allocation chart, value-arc heatmap, structured review writing, saved-items list. Weekly tab was merged in here (PR #42). |
| `/rewards` | Rewards | Sticker board (daily / task / quest / season rewards). Drag, redeem, edit, filter by verb. Redeemed history. |

Redirects: `/weekly` → `/reflection?period=week`, `/command-center` → `/season?view=timeline`, `/kg` → `/forecast`.

## Cross-cutting subsystems

| Subsystem | What it does | Key files |
|---|---|---|
| Pomodoro | 25/5 timer. Inline card on Daily, floating widget elsewhere. Shared state. | `features/pomodoro/`, `stores/pomodoro-store.ts` |
| Habits | Check-ins + streaks; absorbed the old RecurringTask templates in v1.9 (v22). Daily and non-daily cadences both live on `Habit` (`daysOfWeek`, `startDate`, `endDate`). Manage via modal on Daily or sticky strip on Season. | `features/recurring/components/Habit*.tsx` (directory name predates the merge), `stores/slices/habit-slice.ts` |
| Personal skills | Flat 12-entry skill registry, Sonnet quest-skill classifier, `skill.xp.v2` weekly deltas surfaced via SkillTicker. Per-skill `valueTag` aggregated by Reflection M/Q/Y panes. | `stores/slices/personal-skills-slice.ts`, `lib/quest-skill-classifier.ts`, bridge route `POST /classify-quest-skills` |
| Settings | Theme, language, font size, visible tabs, import/export. | `features/settings/`, `stores/ui-store.ts` |
| Daily reset | At day boundary: reset pomodoro counter, recover energy to 80, snapshot yesterday's completion, refresh habit schedules + streaks. | `stores/slices/system-slice.ts` |
| Daily reward trigger | Compound-threshold daily reward sticker when "meaningful day" criteria are met. | `stores/helpers/daily-reward-trigger.ts` |
| Monitor / interventions | Background health checks (~10 min). Produces observations + recommendations + interventions surfaced via the global `StatusIndicator` in `AppHeader`. | `services/monitor-engine.ts`, `services/observation-engine.ts`, `services/orchestrator-service.ts`, `features/planner/components/StatusIndicator.tsx` |
| Reviews (AI) | `analyzeCompletion` and `analyzeTaskCompletion` AI prompts for task/quest/season reviews. Falls back gracefully when the bridge is offline. | `services/ai-analysis.ts`, `lib/ai/provider-proxy.ts`, `lib/ai/prompts/` |
| Obsidian sync | Bidirectional vault ingest/export. Settings panel triggers manual sync. | `services/obsidian-sync-service.ts`, `lib/obsidian-rest.ts`, `scripts/bridge/mcp-bridge.js` Obsidian endpoints |
| Bridge state push | App pushes game state to the local bridge on startup, every 5 min, and 30s after meaningful changes. | `services/state-exporter.ts`, see `docs/mcp-bridge.md` |
| ActivityWatch (optional) | Time-tracking integration. Renders ActivityWatch usage chart on Daily if installed. | `services/activity-watch.ts`, `lib/activity-watch-analyzer.ts` |

## What's NOT in the app (live elsewhere or removed)

- **AI Hub / Council / Profile** modules: removed. Coach / review / plan flows live in the Priaxis Claude Code plugin (`/coach`, `/review`, `/plan` slash commands) and connect via the MCP bridge.
- **XP / level / skills (classic)**: writes frozen behind `GAME_WRITES_FROZEN`. Replaced by `personalSkills` foundation (PR A, 2026-05-10).
- **World engine** (epochs, factions, world variables, world events, orchestra metaphor): removed in v16 migration. The "forecast" surface is the real-world replacement for what world-engine narratives were trying to do.
- **In-app reward narrative AI prose**: removed.

See `docs/ROADMAP.md` for version history and `docs/architecture-debt.md` for what's still being cleaned up.
