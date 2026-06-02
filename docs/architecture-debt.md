# Architectural debt + pivot to real-world grounding

Started 2026-04-25. Long AI-pair-programming has produced a specific shape of opacity. The code is not badly written — but it is hard to hold in the head. This doc is a retrospective of the patterns plus a forward-looking TODO list, including the direction to drop the game metaphor and replace it with real-world predictive visualization.

> **Last audit: 2026-05-15.** Items shipped in PR #49 (worktree A — dead-state v21 cleanup) and this doc's accompanying docs-refresh PR are marked **DONE**. Outstanding work tagged for worktree C (events export + dual-emit consolidation) or marked as future.

## Observed patterns

1. **Local sense everywhere, global sense nowhere.** Every session has added a reasonable next step; no session has audited the whole.
2. **Parallel systems for similar things.**
   - Events: `gameStore.events` (26 types), `plannerStore.eventStream` (55+ types), `taskLogs[]`.
   - Rewards: `rewardPool` (stickers), `rewardActionLogs`, narrative-in-planner-event-payload. **rewardActionLogs + narrative payloads removed in PR #49.** Now only `rewardPool` stands.
3. **Producers without consumers.**
   - ~~`worldState.activeWorldEvents` — populated, never rendered.~~ **DONE** (v21, PR #49)
   - ~~Reward narratives — land in `plannerStore.eventStream` payloads, never rendered.~~ **DONE** (v16 + the `narrativeProgress` type member removed in PR #49)
   - The entire epoch pipeline was silently broken for weeks (fixed 2026-04-24) because no UI surface would have revealed the failure. **DONE** — fields stripped v16, runtime no-ops removed v21.
4. **Vocabulary inflation.** A single concept often has 3–5 named touchpoints. Example was: "the AI sentence about a completed quest" = `quest-slice` callsite + `generateRewardNarrative` service + `plannerStore.addEvent('quest.completed')` + event-type registry + `rewardNarrative` payload key. With PR #49, the narrative service and payload key are gone; only the two event-stream writes remain (still dual-emit — see Worktree C).
5. **Type / data drift.** Types describe one shape; persisted data sometimes has another (e.g. KG `tags` stored as split JSON fragments). Outstanding for KG.
6. **Game-metaphor overlay was largely unused.** Skills, XP, levels, epochs, world-variables, factions overlaid a game layer on top of real-world task/habit/quest tracking. Direction taken (v1.0+): dropped the game layer; kept the *predictive* aspect; grounded it in real-world evidence via the Forecast tab. See `docs/ROADMAP.md` v1.0–v1.6 for the pivot history.

## TODOs

### Reduce opacity

- [ ] **Document which event stream is authoritative for which concern; unify or deprecate the others.** Audit done 2026-05-15: `gameStore.events` for historical reflection (Reflection panes), `plannerStore.eventStream` for monitor/intervention triggers, `taskLogs[]` for stats aggregation. **Disk export shipped in v1.7 (PR #51).** Dual-emit consolidation at call sites still pending — design-heavy, deferred to a future session.
- [x] **Audit every store write for a consumer; delete orphan producers or add readers.** Done 2026-05-15 in PR #49. Removed: `rewardActionLogs`, `dailyTasks`, `dailyCareCompleted`, `worldState.*`. Whole `src/lib/ai/tools/` subdir also gone.
- [ ] **Vocabulary audit** — list duplicated concept names; collapse where possible. Pre-empted partly by PR #49 cleanup; remaining: `experience` / `level` / `currentTitle` / `unlockedTitles` / legacy `skills` (write-frozen but still persisted).
- [ ] Fix KG-tag persistence bug (tags saved as split JSON fragments in bulkAdd path). The defensive cleanup formerly in `world-engine-service.ts` is moot — service deleted in v1.0.
- [x] **Document the architecture so a new session can pick up cold.** Done 2026-05-15: `docs/FEATURES.md`, `docs/ROADMAP.md`, `docs/mcp-bridge.md`, `docs/training-data.md` added; per-tab docs refreshed; `ARCHITECTURE.md` updated.
- [ ] Establish architectural-pause cadence — every N features, one session that adds nothing and leaves a start-here map. (This doc is a partial fulfillment.)

### Drop the game metaphor — status as of 2026-05-15

- [x] **Skills (6 + sub-skills, XP, maxXp).** Persisted `state.skills` field still exists for legacy data but is read-only (no writers). Active replacement: `personal-skills-slice` (v1.2). Could be stripped in a future v22 migration once nothing reads it.
- [x] **XP / level / title (Novice → Grandmaster).** All experience-slice writes frozen by `GAME_WRITES_FROZEN`. Auto-title generation still uses `generateAutoLoreTitle` on season completion — this is a deterministic string-template feature, not the old AI-driven flavor system, and stays.
- [x] **Epochs** — removed in v16 (migration) + v21 (runtime no-ops removed in PR #49).
- [x] **World variables** (`momentum`, `stability`, `prosperity`) — removed in v16 + v21.
- [x] **Factions, `activeWorldEvents`, `createMilestoneEvent`** — removed in PR #49.
- [x] **`loreProfile`** — **kept**, after confirming the season-completion auto-title flow uses `preferredTone` + `taboos` + `worldTheme`. Alive code.
- [x] **Orchestra metaphor** — `orchestra.*` i18n keys, `OrchestraSection`, `Run Now`, `evaluateEpochTransition`: all gone. `orchestrationLog` field still in `GameData` with no writers — eligible for v22 strip.
- [x] **Reward narrative generation** — removed in v1.0 (Phase 2.4 AI-prompt scrub).
- [x] **Reward stickers** — **kept** as the real-world evidence wall.
- [ ] **Council** — bridge routes `/api/council/*` + `scripts/training/collect-council.ts` kept for SFT export pipeline. No in-app surface. Decision pending: keep as training-only source, or remove entirely.
- [ ] **Legacy experience-slice fields** — `experience`, `level`, `currentTitle`, `unlockedTitles`, `skills`, `orchestrationLog`, `titleCatalog`, `progressionConfig` are still persisted with no writers. A v22 migration could strip them. Low-priority — they're cheap on disk and harmless at runtime.

### Build real-world forecaster — status as of 2026-05-15

- [x] **Single-habit forecast card.** Shipped v1.0–v1.1. Sleep-early-style "100/120 days → 6-month projection" exists.
- [x] **Area-level forecast.** Cross-cutting category/velocity/engagement plotting (PR #46) groups by entity type + category on the trajectory map.
- [ ] **Combined whole-life forecast.** Not yet — the trajectory map shows individual items, not an aggregated "your life" forecast.
- [ ] **Counterfactual slider** ("drop habit X to 60% — here's what changes"). Not yet.
- [ ] **Calibration tracking (F8).** Deferred 2026-04-29 — `docs/superpowers/plans/2026-04-29-forecast-f8-calibration.md`.

## Related context

- `docs/SYSTEM_EVENTS.md` — documents the dual event system; updated 2026-05-15 to reflect post-cleanup state.
- `docs/_archive/2026-04-05-app-testing-feedback.md` item #12 (hidden skills grid) foreshadowed this pivot.
- Project memory `project_world_engine_next.md` — the 4 outstanding subitems are obsolete after v1.0; can be cleared.
