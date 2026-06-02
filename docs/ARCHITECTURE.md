# Priaxis Architecture

Last updated: 2026-06-01

## Project Structure

```
src/
├── App.tsx                     # Shell: routing, theme, store init, lifecycle
├── main.tsx                    # Entry point
├── components/                 # Shared UI
│   ├── layout/                 #   AppHeader, AppFooter, Navigation
│   ├── ui/                     #   Badge, Button, Card, Input, Modal, DatePicker
│   ├── form/                   #   FormPrimitives (shared form modal scaffolding)
│   ├── review/                 #   ReviewPrimitives (shared review modal scaffolding)
│   ├── ClaudeCodeHintCard.tsx  #   App-header hint
│   ├── DoDCompletionModal.tsx  #   Definition-of-done completion check
│   └── PixelProgressBar.tsx    #   Shared progress bar
├── config/                     # Constants, intervention triggers
├── constants/                  # Task constants
├── features/                   # Feature modules (see below)
├── hooks/                      # Shared hooks
├── lib/                        # Utility libraries (see below)
├── routes/                     # Route definitions
├── services/                   # Long-lived background services (monitor, exporters, AI)
├── stores/                     # Zustand state management (see below)
├── styles/                     # Theme, global styles, animations
└── types/                      # TypeScript type definitions
```

## Feature Modules

| Feature | Status | Notes |
|---------|--------|-------|
| `daily/` | live route `/daily` | Daily tasks, time allocation chart, journal modal, task review, inline habit strip (no recurring strip — `RecurringTask` was merged into `Habit` in v1.9) |
| `season/` | live route `/season` | Story-map / card-grid / timeline views, quest form modal, season wizard, habit chip strip, season review, category manager, skill ticker |
| `quest/` | live route `/quest` | Quest list page (kept as its own route alongside `/season`); helper module also exports `QuestFormModal` used by `season` and `forecast` |
| `forecast/` | live route `/forecast` | Metaculus-style probability board with Open / Resolved tabs, trajectory map, KG right rail, calibration, and estimate/resolution detail modal. Data sourced from `runs/forecasts/board.json` via the bridge |
| `rewards/` | live route `/rewards` | Reward sticker board |
| `reflection/` | live route `/reflection` | 4-pane PeriodSwitcher (Week / Month / Quarter / Year), value heatmaps, structured review modal, saved items, daily-success modal |
| `kg/` | embedded in Forecast; `/kg` redirects to `/forecast` | Knowledge graph browser/review components live in the Forecast right rail |
| `pomodoro/` | floating widget | Pomodoro timer + settings |
| `settings/` | modal | Settings, data import/export |
| `recurring/` | helper only (legacy name) | `HabitCard` + `HabitFormModal` + `HabitList` (consumed by `daily` and by Season's sticky strip). Directory name predates the v22 merge — slated for rename in v2.0. `RecurringTask*.tsx` and `RecurringPage` are gone. |

> Routes that used to exist and are now redirects: `/weekly` → `/reflection?period=week` (PR #42), `/command-center` → `/season?view=timeline`, `/kg` → `/forecast`. The previously-redirected `/quest` is now its own live route again. Removed entirely: the in-app AI Hub, Council, Profile module. Coach / review / plan flows live in the Priaxis Claude Code plugin.
>
> See `docs/FEATURES.md` for a tab-by-tab live-feature index, and `docs/tabs/<name>.md` for per-tab detail.

## State Management (Zustand)

### Main Game Store

`game-store.ts` composes 11 slices via Zustand's slice pattern, with versioned migrations (currently **v24**, see `src/stores/migrations/`) for schema evolution.

**Persisted shape — nested `AppState` (v24+).** As of the v2.0 GameData rebuild (v23a strip + v23b reshape, May 2026), the store no longer persists a flat blob; it persists a nested `AppState` (`src/types/app-state.ts`) grouped into eight clusters:

| Cluster | Holds (was, when flat) |
|---------|------------------------|
| `entities` | `tasks` (`customTasks`), `quests` (`mainQuests`), `seasons` (`activeSeasons` — live working set, mixed status), `categories` |
| `archive` | archived `tasks`, `quests`, `habits`, and `seasons` (was `seasonHistory`) |
| `recurring` | `habits` |
| `seasonRestart` | `windows`, `log`, `archivePacks`, `lineage` (was `restart*`/`seasonArchivePacks`/`seasonLineage`) |
| `profile` | `skills` (was `personalSkills`), `beliefs` (`beliefSystem`), `lore` (`loreProfile`) |
| `execution` | `events`, `dailySnapshots` (was `dailyCompletionSnapshots`) |
| `rewards` | `pool` (`rewardPool`), `dailyText`, `lastDailyDate` |
| `system` | `lastReset`, `version` |

Reads go through named selectors in `src/stores/selectors.ts` (`selectTasks`, `selectActiveSeasons`, …) rather than touching the shape directly — this accessor seam is what let the reshape land without rewriting ~700 call sites. Note `selectActiveSeasons` returns the whole `entities.seasons` working set verbatim (it is NOT status-filtered — `updateSeason` flips status in place). Several formerly-stored fields are now **recompute-on-read**: habit streaks/totals (from `Habit.completionHistory`, via `lib/habits/derive-habit-stats.ts`) and skill `totalXP` (summed from `skill.xp.v2` events, via `lib/skills/derive-skill-xp.ts`).

| Slice | File | Responsibility |
|-------|------|----------------|
| Task | `task-slice.ts` | Task CRUD, completion, archiving (writes `entities.tasks` / `archive.tasks`) |
| Quest | `quest-slice.ts` | Quest CRUD, archiving, task-to-quest promotion |
| Season | `season-slice.ts` | Season management, archive packs, lineage (post-flatten model: no chapters) |
| Progress | `progress-slice.ts` | Progress propagation: task → quest → season |
| Habit | `habit-slice.ts` | Habit CRUD, check-ins. Streaks/totals are derived on read (not stored). Non-daily cadences live on `Habit.daysOfWeek` / `startDate` / `endDate` (v22 recurring merge). |
| Category | `category-slice.ts` | Task category CRUD |
| Event | `event-slice.ts` | Game event creation with relation tracking (`execution.events`) |
| Experience | `experience-slice.ts` | Belief-system config only (`setBeliefMode`, `setProfileBeliefs`). Legacy XP / level / stats / title write paths were removed in the v23a strip. |
| PersonalSkills | `personal-skills-slice.ts` | 12-entry skill registry; `addSkillXP` emits `skill.xp.v2` events (XP is derived from events, not stored). `mergeSkills` emits a transfer event; `renameSkill` rewrites historical event skill names so derived XP follows. |
| TitleReward | `title-reward-slice.ts` | Reward-sticker CRUD, pricing, board layout (`rewards.*`). Title progression was dropped in the v23a strip. |
| System | `system-slice.ts` | Daily reset, quest unlock checks, data import/export/reset |

Persistence: serializable `AppState` data is persisted to localStorage under `priaxis:game`. A pre-hydration namespace shim copies legacy keys such as `earthOnlineDataV3` into `priaxis:*` before Zustand reads them. Action functions are stripped automatically.

> **Skills foundation (2026-05-10).** The legacy RPG `addSkillXP<C>(category, skill, xp)` was removed in PR A; `personal-skills-slice` provides a flat 12-entry registry. `addSkillXP(skillName, xp, ctx)` emits `skill.xp.v2` events. Quest skills are tagged by a Sonnet classifier via the bridge route `POST /classify-quest-skills`. See `docs/superpowers/specs/2026-05-10-skills-foundation.md`.

### Standalone Stores

| Store | File | Storage Key | Purpose |
|-------|------|-------------|---------|
| UI | `ui-store.ts` | `priaxis:ui` | Theme, language, font size, visible tabs, modal states |
| Pomodoro | `pomodoro-store.ts` | `priaxis:pomodoro` | Timer state, linked task |
| Planner | `planner-store.ts` | `priaxis:planner` | Health metrics, monitor observations/recommendations, intervention state, event stream |
| Journal | `journal-store.ts` | `priaxis:journal` | Daily success journal, weekly reviews, draft navigation |
| KG | `kg-store.ts` | `priaxis:kg` | Knowledge graph nodes/edges, synthesis metadata |

### Store Helpers

`stores/helpers/`: `defaults.ts`, `date-utils.ts`, `rewards.ts` (pricing, placement), `season-utils.ts`, `normalize.ts`.

## Hierarchy Model

Three-tier hierarchy (post-flatten):

```
Season (life phase, 3-12 months)
  └── Quest (project, 1 week - 3 months)
        └── Task (atomic action)
```

Progress propagates upward automatically:
- Quest progress = completed tasks / total tasks
- Season progress = average quest progress across active + completed quests

See `progress-propagation.md` for detailed formulas and edge cases.

> **Migration note.** The old `Chapter` tier between Season and Quest was flattened in May 2026. Vestigial `chapterId` fields on `Habit` (post-v22 merge) and a few monitor types remain for legacy data import; new code should not write them. The `RecurringTask` type was merged into `Habit` in v1.9 (v22). The **v2.0 GameData rebuild** has since landed in two stages — **v23a** (persist v23, strip dead/RPG/title/weekly/resource fields) and **v23b** (persist v24, flat→nested `AppState` reshape + recompute-on-read). The localStorage key-namespace migration has also landed as a pre-hydration copy shim (`earthOnlineDataV3` → `priaxis:game`, `uiSettings` → `priaxis:ui`, etc.). See `docs/superpowers/specs/2026-05-20-v2.0b-migration-design.md`.

Tasks use the Eisenhower matrix (urgent/important) for prioritization. Quest importance is inherited by linked tasks.

## Libraries (`lib/`)

| Directory/File | Purpose |
|----------------|---------|
| `ai/` | AI provider proxy (`provider-proxy.ts` → bridge `/ai/claude/query`), JSON parsing (`parse-json.ts`), prompt builders in `prompts/` for daily/weekly/completion review. The agent-tool subsystem (`tools/`, `tool-executor.ts`) was deleted in v1.6 with the AI Hub. |
| `quest-skill-classifier.ts`, `quest-skill-backfill.ts` | Sonnet quest-skill classifier client + one-shot backfill flow (calls bridge `POST /classify-quest-skills`) |
| `bridge-sse.ts` | Singleton EventSource wrapper. Refcounted; closes 100ms after last unsubscribe. Fixed 6-connection pool exhaustion (PR #43). |
| `reflection-period.ts` | Local-tz date math for the 4-pane PeriodSwitcher (`dateKeyFor`, `prevDateKey`, `nextDateKey`) |
| `kg/` | Knowledge graph types, tools, context manager |
| `i18n/` | Single `translations.ts` with `{zh, en}` pairs, `useTranslation` hook |
| `storage/` | Storage adapter abstraction (localStorage, file-based JSON for bridge) |
| `bridge.ts` | MCP bridge HTTP client |
| `mcp.ts` | Model Context Protocol integration |
| `category-colors.ts` | Category → theme color resolver |
| `hierarchy-status.ts` | Effective status computation (locked/active/completed) |
| `player-progression.ts` | Level/XP progression calculations (kept for reads only after game-write freeze) |
| `progress-utils.ts` | Progress tracking helpers |
| `reward-parser.ts` | Parse reward sticker definitions |
| `daily-reward-threshold.ts` | "Meaningful day" threshold for reward eligibility |
| `season-emoji.ts`, `season-progress.ts`, `season-deadline.ts` | Season presentation helpers |
| `task-quadrant.ts` | Eisenhower quadrant classification |
| `weekly-review.ts` | Weekly review snapshot helpers |
| `notification-service.ts` | Browser notifications + service worker |
| `obsidian-rest.ts` | Obsidian vault REST API |
| `id.ts`, `date-utils.ts`, `focus-time.ts`, `activity-watch-analyzer.ts` | Misc utilities |
| `tab-preloader.ts` | Lazy-load page modules on demand + tab config |

## Services

Long-lived background services. Most start once from `App.tsx`.

| Service | Purpose |
|---------|---------|
| `state-exporter.ts` | Pushes game state snapshots to the bridge (startup, every 5 min, 30s after meaningful change) |
| `monitor-engine.ts` | Background health checks (~10 min). Builds observations + recommendations + interventions for the Forecast/Reflection surfaces. |
| `observation-engine.ts` | Pure builder of `MonitorObservation[]` from current game state — consumed by monitor-engine |
| `orchestrator-service.ts` | Pure builder of `MonitorRecommendation[]` from observations — consumed by monitor-engine |
| `planning-snapshot.ts` | Captures planner snapshots used by observation/orchestrator |
| `system-monitor.ts` | Forwards monitor interventions to the bridge for external nudges |
| `reflection-service.ts` | Structured reflection handling for the planner UI |
| `ai-analysis.ts` | Local AI calls for `analyzeCompletion`, `parseAIJson` (used by review modals). Falls back gracefully when bridge is offline. |
| `data-export.ts` | User data import/export (bridge sync, JSON download) |
| `obsidian-sync-service.ts` | Obsidian vault ingest/export, used by Settings |
| `activity-watch.ts` | ActivityWatch time-tracking integration |

> **Removed services** (historical reference): `ai-hub-service`, `context-engine`, `design-ai`, `design-prompt`, `orchestrated-design`, `orchestra-critics`, `season-ai`, `world-engine-service`, `strategy-engine`, `kb-context`. AI orchestration now lives in the Priaxis Claude Code plugin via the MCP bridge.
>
> **Live AI surface** in the app: only the **completion-review** path. `TaskReviewModal`, `QuestReviewModal`, and `SeasonReviewModal` call `analyzeCompletion()` / `analyzeTaskCompletion()` in `services/ai-analysis.ts`, which posts to the bridge `/ai/claude/query` proxy (Claude). The bridge also serves `POST /classify-quest-skills` for the personal-skills classifier (Claude). Everything else AI-flavored runs OUT of process (Priaxis Claude Code plugin, harness, training pipeline) — see `docs/mcp-bridge.md`. Scheduled agents (the `review-agent`) run on DeepSeek through the `scripts/ai/` agent layer (`runAgent()` → `/ai/deepseek/query`), with every run captured to the `runs/llm-calls/` corpus. The in-app reflection "report" generator (`callLLM()` in `services/llm-client.ts`) is also wired to that DeepSeek route (`/mcp/ai/deepseek/query` via the vite proxy) — "Regenerate" produces a real narrative, captured the same way; it degrades to the structured report on error.

## i18n

Single source of truth: `src/lib/i18n/translations.ts`

```typescript
const translations = {
  'nav.daily': { zh: '...', en: 'Daily' },
  // ~1,500 keys
} as const satisfies Record<string, { zh: string; en: string }>;
```

`TranslationKey` is auto-derived. Usage: `const { t } = useTranslation()` then `t('key')` or `t('key', { param: 'value' })`.

AI service content (review prompts, tool descriptions) lives in `lib/ai/prompts/*.ts`, not in `translations.ts` — it has complex nested structures and language-specific prompt logic.

## Tech Stack

- **React 19** + TypeScript
- **Zustand** with persist + Immer for complex mutations
- **styled-components** (theme tokens in `styles/theme.ts`, 4 variants — Solarized Light/Dark, Tomorrow Night Blue, VS Dark)
- **Vite** (bundler, port 3001 dev)
- **vitest** (unit + features projects, jsdom for component tests)
- **Claude Agent SDK** (`@anthropic-ai/claude-agent-sdk`) — used by the in-app completion-review and the Sonnet quest-skill classifier (via bridge `/ai/claude/query`) and the `forecast-board-agent` (not migrated); OAuth-based, no API key needed
- **DeepSeek** — scheduled agents (e.g. `review-agent`) run on DeepSeek via `runAgent()` (`scripts/ai/agent-loop.js`) behind the bridge `/ai/deepseek/query` route; every run is captured to `runs/llm-calls/YYYY-MM/DD.jsonl`. Env: `DEEPSEEK_API_KEY` / `DEEPSEEK_BASE_URL` / `DEEPSEEK_MODEL`. Optional Langfuse mirror.
- **MCP bridge** (`scripts/bridge/mcp-bridge.js`, port 3002, tmux-managed)
- **ActivityWatch** (optional time tracking)
