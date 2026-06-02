# Roadmap

Version history + planned work. Bucketed by big-shift "minor versions" (v0.x ↔ v1.x is the reality-model pivot). Within each minor version, key features are listed by approximate ship date. Patch-level fixes are omitted — see `git log` for the long tail.

The project started in late 2025 (commit `0f0d39c — Initial commit: Earth Online game v3.1`). The dated history below begins at v0.1, when the seasons → quests → tasks shape stabilized.

---

## Live versions

### v0.1 — Core hierarchy (early 2026)

- Seasons → Quests → Tasks with progress propagation
- Daily / Quest / Season tabs (initial layouts)
- Daily-tasks 6-flag care checklist (later removed in v1.6)
- styled-components theme tokens (Solarized Light/Dark, Tomorrow Night Blue, VS Dark)
- Persisted Zustand store with versioned migrations

### v0.2 — Habits, recurring, pomodoro (Feb 2026)

- Habit tracker with check-in streaks (PR #7)
- Recurring-task templates (daily/weekly/monthly)
- Pomodoro widget (floating + later inline card)
- Multi-season system (PR #4)
- Quest hierarchy + Chapter layer

### v0.3 — AI features + harness pipeline (March 2026)

- Agent CLI tool (`scripts/cli/priaxis-cli.js`, PRs #5, #6) — read/edit seasons/quests/tasks via the bridge
- Priaxis MCP server (`scripts/bridge/priaxis-mcp.js`, commit `4e30e3c`) — native MCP tools
- Phase 2: orchestrator + KG store
- Phase 3: Wisdom Council
- Phase 4: harness pipeline (storage adapter, trajectory collection)
- Phase 5: world-engine service (later removed in v1.0)
- Phase 6: AI Hub — unified in-app AI panel (later removed in v1.0)
- Obsidian bidirectional sync design (commit `8d0d9f1`)
- Comprehensive test epic — 595 vitest + 78 Playwright scenarios (PR #11)
- Reward sticker redesign with verb chips (commit `6eda6b6`)
- Centralized prompt management (PR #25)

### v0.4 — UI consolidation (early April 2026, PRs #12–#19)

- Obsidian PARA rework (PR #12)
- MoSCoW removal (PR #13)
- Harness effort refactor (PR #14)
- Practice-sync docs (PR #15)
- UI consistency + density overhaul (PR #16)
- Priaxis Claude Code plugin shipped (PR #17) — `/coach`, `/review`, `/plan` slash commands
- Frontend cleanup (PR #18)
- Removal of in-app AI widgets (PR #19)

---

## v1.x — Reality-model pivot (April–May 2026)

The shift from a game-metaphor overlay (XP, levels, factions, epochs) to a real-world forecaster. Started 2026-04-25 (see `docs/architecture-debt.md`).

### v1.0 — Forecaster MVP + game-metaphor freeze (PR #26)

- v16 persistence migration strips `skills`, `experience`, `level`, `currentTitle`, `unlockedTitles`, `titleCatalog`, `loreProfile`, `orchestrationLog`, `aiCache`, world-engine sub-fields (`epoch`, `factions`, `worldVariables`, `activeWorldEvents`, `lastEvolutionAt`)
- `GAME_WRITES_FROZEN=true` sentinel makes legacy XP/level write paths no-op
- World-engine service deleted; `EpochCard`, `OrchestraSection` removed from ProfileModal
- `/forecast` route + sidebar nav entry
- Habit-forecast cards (rule-based + AI-described)
- Compute, describe, calibration, timeline-utils helpers
- Forecast IR phases (1.1 → 1.5)
- pm2 cron — `forecast-board-agent` regenerates `runs/forecasts/board.json` daily at 6am
- AI completion-review prompts scrubbed of game-metaphor language
- Daily-journal redesign (merged from `feature/season-gui-scroll-grid`)

### v1.1 — Forecast Phase A (PR #46)

- Metaculus-style board MVP — agent + UI + types
- IR-2/3/4: slim card + detail modal + reframed swing
- IR-3: timeline-map view + overdue tab
- IR-5: diversified forecast types in agent prompt
- Inline labels on timeline beads
- Cross-cutting category/velocity/engagement plotting
- Per-habit deep-forecast skill (CLI + web display)
- Mobile padding + tab persistence + map filter
- Spatial trajectory redesign + shape-by-type markers (PR #46)

### v1.2 — Personal-skills foundation (PR A, ~2026-05-10)

- New `personal-skills-slice` with 12-entry registry
- `addSkillXP(skillName, xp, ctx)` writes + emits `skill.xp.v2` events
- Sonnet quest-skill classifier exposed at bridge route `POST /classify-quest-skills`
- One-shot skill backfill on first hydration (`quests.backfilled` event)
- Legacy `addSkillXP<C>(category, skill, xp)` dropped
- v20 migration — adds personalSkills slice
- SkillTicker on Season page surfaces weekly deltas
- Simplified XP formula + `addExperience` deprecated
- `addQuest` + `updateQuest` + `convertTaskToQuest` invoke classifier

### v1.3 — Season redesign (PRs #37, #38)

- Single-page Season wizard (collapsed from multi-step)
- `STORY_VIEWBOX` procedural SVG lane (`SeasonStoryLane`)
- `QuestNode` component with 6 visual states
- `SeasonStoryMap` container + windowing for long lanes
- `SeasonToolbar` with view toggle + value-filter chips
- `BackfillBanner` subscribes to `quests.backfilled` event
- Replace season archive with hard delete
- Bidirectional DoD ↔ task sync + 36 helper/integration tests
- Locked-seasons visual treatment (dim + lock badge)
- `+ Add quest` pill alongside quest badges

### v1.4 — Weekly → Reflection merge (PR #42)

- New `src/features/reflection/` directory replacing `features/planner/` shell
- 4-pane `PeriodSwitcher` (Week / Month / Quarter / Year)
- Unified period-aware `ReviewModal`
- `journal-store` extended with `reviews: Record<ReflectionPeriod, Review[]>` and `reports`
- URL-driven period state (`?period=...&date=...`)
- `ValueArcHeatmap`, `ValueAllocationChart`, `SavedItemsSection`
- Standalone Weekly tab + components deleted

### v1.5 — Polish + bug fixes (PRs #39–#45, #47, #48)

- Daily-journal: captured affirmations show for past days (#39)
- Forms: skip post-reset auto-save fire (#40)
- Task: inline link picker on daily grid (#41)
- SSE singleton + bridge-sync version guardrail + per-day pomo history (#43) — fixes 6-connection SSE pool exhaustion
- Season History card delete (#44)
- Gitignore design-archive zips (#45)
- Quest: Enter in DoD item appends a new row instead of submitting (#02910d5)
- Reflection: use local-tz date for "today" + month bounds (#47)
- Reflection: weekly pomo count falls back to task.pomodoroCount (#48)

### v1.6 — Dead-state cleanup (PR #49, 2026-05-15)

- v21 persistence migration strips `worldState`, `dailyTasks`, `dailyCareCompleted`, `rewardActionLogs`
- Whole `src/lib/ai/tools/` AI Hub agent-tool subsystem deleted
- DailyCare 6-flag legacy checklist fully removed
- Frozen `addWorldEvent` / `updateCurrentEpoch` / `runOrchestrationCycle` no-ops removed
- `narrativeProgress` orphan event-payload type deleted

### v1.7 — Events disk export (PR #51, 2026-05-15)

- `scripts/persistence/event-export.js` — flushed `gameStore.events`, `taskLogs[]`, `plannerStore.eventStream` to a flat per-day `runs/events/*.jsonl` on every state push
- Per-day dedup keyed by event `id` (game/planner) or synthesized `tl:<type>:<task.id>:<timestamp>` (taskLogs)
- 180-day retention sweep on bridge boot + every 24h
- 14 new tests in `scripts/__tests__/event-export.test.mjs`
- **Superseded by Foundation A (2026-05-23):** `recordEvent` → `POST /api/telemetry` is now the primary writer to monthly `runs/events/YYYY-MM/DD.jsonl`; `flushFromBridgeState` is a manual backstop; retention OFF by default. See the AI Data Platform Foundations section below.

### v1.8 — Standardization + Skills depth (PRs #56–60, 2026-05-16–17)

- `valueTag` wired through skill events + per-period aggregators (PR #56) — Reflection M/Q/Y panes now show value-allocation charts that aren't silently all-zero
- Typography theme scale — every styled-component reads `theme.typography.sizes/weights`, no raw px/rem (PR #57)
- App-standardization + **Reflect Review modal redesign Option C** (PR #58) — also folds in quest compact redesign + locked-seasons full collapsible UX
- ReportCard distinguishes "no report" from "empty narrative" (PR #59)
- QuestFormModal force-remount per quest, prevents cross-edit DoD leak (PR #60)
- Reflection stabilization tail: cross-period content leak, chart math, monthly Skills XP wiring, season % pooling across all active seasons, classifier fix, active-only details, monthly delta
- Forecast Phase B effectively completed: shape-by-type markers (PR #46), Y-axis renamed to "likelihood", Overdue promoted to its own tab (`ForecastPage.tsx`)
- Layout polish: page max-width 1300→1400px, Daily matrix column widened, tab boundary spacing aligned, i18n localization of Daily/Reflection panel titles

### v1.9 — Habit consolidation (2026-05-18)

- **RecurringTask merged into Habit** + v22 migration (`v22-merge-recurring-into-habits.ts`) — one fewer duplicate concept (`architecture-debt.md` §4 vocabulary inflation)
- Hide off-schedule weekly habits + refresh streaks on daily reset
- Closes the v1.x line. GameData type cleanup deferred to v2.0 rebuild rather than trimmed in pieces.

---

## v2.x — Post-pivot architecture (planned)

The v1.x line landed the *features* of the reality-model pivot. v2.x is the **architectural rebuild** that makes the data shape match the system that actually exists today — and then the AI features built on top.

### v2.0 — GameData rebuild + skeleton integrations

The current `GameData` type is a layered accretion: the post-pivot system (personalSkills, titles-on-season-complete, rewardPool, habit-post-merge) sits on top of game-metaphor remnants (aggregate `experience` and `level`, the old 6-skill `skills` tree, `progressionConfig`, `orchestrationLog`). A surgical strip is the wrong move — the game model is *intertwined* with season/quest/task. The right move is a **rebuild** around the current concepts plus the **skeleton** of how forecast / world-engine / skills connect.

**What XP / titles actually are today (post-pivot):**
- XP is **kept** — but per-skill, real-world skills (`personalSkills` slice, v1.2), not the aggregate `experience` value
- Titles are **kept** — season completion grants a title via `generateAutoLoreTitle` (`season-slice.ts:179`) and writes into `titleCatalog` / `unlockedTitles`
- The RPG aggregate (`experience`, `level`, old `skills` 6-tree, `progressionConfig`, `orchestrationLog`) is dead and should not be carried forward

**Scope:**
- Audit every field in `GameData`; design a new type from current concepts (tasks/quests/seasons/chapters, habits post-merge, personalSkills, titles, rewardPool, loreProfile, pomodoro history, event streams)
- Migration v23 maps old → new shape (cannot be a simple key-strip; some keys are renamed/repositioned)
- **Skeleton** of forecast ↔ skills (per-skill forecast surface; skill growth as a forecastable trajectory)
- **Skeleton** of world-engine ↔ skills (skill growth feeds the simulator; season completion updates sim state)
- **Skeleton** of world-engine ↔ forecast (forecast tab as the world-engine surface — the *shape* of the connection, not full features)
- Dual event-emit consolidation (`gameStore.events` vs `plannerStore.eventStream`) lands here if it fits the rebuild naturally

**Out of scope (→ v2.5):** F8 calibration, whole-life aggregated forecast, counterfactual slider, monitor-as-forecast UI, priaxis-cli/MCP feature expansion, new AI features.

### AI Data Platform — Foundations (in flight, parallel to v2.0)

The data-collection groundwork the v2.5 AI features train on.

- **Foundation A — behavioral telemetry (SHIPPED, merged to main 2026-05-23).** `recordEvent()` (`src/lib/telemetry/record-event.ts`) is the sole automatic writer of the behavioral corpus, POSTing each `TelemetryEvent` fire-and-forget to the bridge `POST /api/telemetry` → `runs/events/YYYY-MM/DD.jsonl` (monthly subdirs). `flushFromBridgeState` demoted to a manual reconciliation backstop; the old `taskLogs` source dropped; retention OFF by default (`EVENTS_RETENTION_DAYS`).
- **Foundation B — DeepSeek provider + LLM-call capture + Langfuse (SHIPPED).** New `scripts/ai/` layer (`deepseek-provider.js`, `agent-loop.js` `runAgent()`, `llm-capture.js`, `langfuse.js`) behind the bridge `POST /ai/deepseek/query` route. `review-agent` migrated from Claude to DeepSeek and stamps the run `traceId` onto its draft. Every agent run is captured to `runs/llm-calls/YYYY-MM/DD.jsonl` (one `LLMCallTrace` per run; permanent); optional Langfuse mirror.
- **Next — verdict-join:** pair each captured AI draft with the user's accept / edit / reject (via the stamped `traceId`) to produce labeled training pairs. Then migrate the forecaster (`forecast-board-agent`, still on Claude) onto the DeepSeek loop.

### v2.5 — AI feature expansion

Built on the v2.0 skeleton.

- Forecaster fills out: F8 calibration tracking (`docs/superpowers/plans/2026-04-29-forecast-f8-calibration.md`), whole-life aggregated forecast, counterfactual slider ("drop habit X to 60%, what changes?")
- Monitor surfaced as a forecast feature (`docs/superpowers/plans/2026-05-08-monitor-as-forecast-feature.md`) — the 912 LOC engine becomes visible
- priaxis-cli + MCP server expansion — new tools driven by what slash commands need
- Council pipeline decision (`architecture-debt.md` §43) — keep as training-only / remove / re-surface
- Training data pipeline maturation, leveraging v1.7 events disk export for SFT
- New AI features TBD

---

## In progress / half-done

| Item | Status | Tracking |
|---|---|---|
| Reality-model code cleanup worktree | 1 unmerged commit, kept on 2026-05-11; revisit during v2.0 rebuild | `project_reality_model_cleanup_deferred` memory |
| Daily tab visualization improvements | Queued, independent of v2.0 | `project_daily_tab_viz` memory |
| Cross-cutting cleanup remnants | Most shipped (SSE singleton in PR #43, etc.); residual nits in `docs/superpowers/plans/2026-05-08-cross-cutting-cleanup.md` | Fold into v2.0 rebuild PRs where they touch the same surfaces |

## Dropped / superseded

- Skills (9-skill 3-archetype RPG grid) — replaced by personalSkills (v1.2). Real-world skill XP is alive; the RPG tree is dead.
- Aggregate XP + level (Novice → Grandmaster level curve) — frozen v1.0, slated for v2.0 rebuild. Per-skill XP and season-completion titles **survive** in the post-pivot model.
- Epochs (`worldState.epoch`, `EpochCard`, `evaluateEpochTransition`) — removed v1.0
- World variables (momentum / stability / prosperity) — removed v1.0
- Factions, `activeWorldEvents`, `createMilestoneEvent` — removed v1.6
- Orchestra metaphor (`OrchestraSection`, `Run Now` button, `orchestrationLog`) — removed v1.0 / v1.6
- AI Hub, Council, Profile module — removed v0.4, training-data Council pipeline kept
- Reward narrative AI prose generation — removed v1.0
- Reward action logs (free-text log) — removed v1.6 (rewardPool covers the structured data)

See `docs/architecture-debt.md` for what's still being audited.
