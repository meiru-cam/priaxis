# System Events

Last updated: 2026-05-15

Three parallel event stores live in the persisted state. Each serves a different concern; consolidation is on the **worktree C** roadmap. This doc captures the current shape + the dual-emit pattern so callers don't have to read every slice to know where to wire a new event.

## The three stores

### 1. Game events (`gameStore.events`)

Rich domain events with optional AI analysis fields. Persisted in `events: GameEvent[]`, cap 2000 (oldest purged).

**Authoritative for:** historical reflection surfaces (Reflection tab — `YearPane`, `QuarterPane`, `SkillTicker`), value-arc heatmap.

**~26 event types** across 9 categories:

| Category | Types |
|---|---|
| Task (8) | `task.created`, `task.completed`, `task.checklist_tick`, `task.paused`, `task.resumed`, `task.deleted`, `task.progress`, `task.promoted` |
| Quest (5) | `quest.created`, `quest.completed`, `quest.updated`, `quest.paused`, `quest.resumed` |
| Season (3) | `season.created`, `season.completed`, `chapter.completed` (legacy, post-flatten no new chapter events) |
| Skill (3) | `skill.xp` (legacy RPG, frozen), `skill.levelup` (legacy), `skill.xp.v2` (personal-skills registry — active) |
| Reflection (4) | `reflection.started`, `belief.observed`, `inner.permission`, `pattern.recognized` |
| Resource (2) | `rest.recorded`, `sleep.recorded` |
| Pomodoro (1) | `pomodoro.completed` |
| System (1) | `quests.backfilled` |
| State (1) | `state.changed` |

**Shape** (`src/types/event.ts`):

```typescript
interface GameEvent {
  id: string;                    // 'evt_<random>'
  type: EventType;
  timestamp: string;             // ISO 8601
  entity: EventEntity;           // { type, id, name }
  details: Record<string, unknown>;
  relations: EventRelations;     // causes, causedBy, subevents, temporal
  analysis: EventAnalysis | null; // AI-generated; no longer populated at runtime
}
```

Emitted via `createEvent()` in `event-slice.ts`, called from `task-slice`, `quest-slice`, `experience-slice`, `season-slice`, `habit-slice`, `personal-skills-slice`.

### 2. Planner events (`plannerStore.eventStream`)

System-level event stream tuned for the monitor/intervention loop. Stored in `eventStream: PlannerEvent[]`, cap 1000, payloads auto-stripped after 30 days.

**Authoritative for:** real-time interventions (monitor-engine subscribes to this), `StatusIndicator` rendering, intervention triggers.

**~55+ event types** across 8 categories (in `src/types/planner.ts`):

- Task lifecycle (9: `task.{created, started, paused, resumed, completed, checklist_tick, deleted, deadline_changed, priority_changed}`)
- Quest lifecycle (7)
- Chapter / season lifecycle (4 — legacy)
- Design lifecycle (6 — mostly legacy from AI Hub era)
- Intervention (5: triggered / acknowledged / escalated / resolved / dismissed)
- Conversation (5 — legacy AI Hub era)
- Reflection (3+: `reflection.task_completed`, `reflection.quest_completed`, `summary.weekly_generated`)
- System (`system.monitor_tick`, `system.status_changed`)

**Shape**:

```typescript
addEvent(type, entity, payload, metadata?)
// metadata: { source: 'system'|'user'|'ai', importance, causedBy, relatedEvents }
```

Query helpers in `planner-store.ts`: `getRecentEvents(count)`, `getEventsByType(type)`, `getEventsByEntity(entityType, entityId)`.

### 3. Task logs (`gameStore.taskLogs`)

Low-level append-only audit log. Stored in `taskLogs: TaskLog[]`, unbounded.

**Authoritative for:** date-keyed stats aggregation in `lib/date-utils.ts` (counts completed-per-day). **Not rendered anywhere directly** — purely a denormalized index.

**5 entry types**, in `src/types/task.ts`:

```typescript
interface TaskLog {
  type: 'create' | 'complete' | 'update' | 'delete' | 'archive';
  task: { id: string; name: string };
  timestamp: string;
  details?: { field: string; old: unknown; new: unknown };
  review?: string;
  reviewSatisfaction?: number;
}
```

## Dual-emit pattern (known overlap)

Some lifecycle events are emitted to **both** `gameStore.events` AND `plannerStore.eventStream` from the same slice action. Confirmed sites:

| Slice | Method | Both stores receive |
|---|---|---|
| `task-slice` | `addTask`, `updateTask` (checklist tick + deadline change), `completeTask`, `deleteTask` | `task.created`, `task.checklist_tick`, `task.deadline_changed`, `task.completed`, `task.deleted` |
| `quest-slice` | `addQuest`, `completeQuest` | `quest.created`, `quest.completed` |
| `season-slice` | `fireSeasonCompletionEffects` | `season.completed` |
| `habit-slice` | `checkInHabit` (sometimes) | `habit.checkin` |
| `personal-skills-slice` | `addSkillXP` | `skill.xp.v2` |

This is intentional today (different consumers per store) but creates write-amplification. **Future work (Worktree C Phase 2):** pick one primary store per lifecycle event and have the secondary consume via subscriber, removing the dual emit at call sites.

## Disk export (Foundation A — behavioral telemetry)

The **primary** writer is `recordEvent()` (`src/lib/telemetry/record-event.ts`): on every emit it does a fire-and-forget `POST /api/telemetry` to the bridge, which appends ONE JSONL line synchronously via `scripts/persistence/event-log.js` (`appendEvent`). HTTP handler: `scripts/bridge/telemetry-handler.js`; server-side route mutations emit via `scripts/bridge/server-emit.js`. The canonical event type is `TelemetryEvent` in `src/lib/telemetry/types.ts` (fields: `schemaVersion, id, ts, seq, actor, entity{type,id,name}, action, diff?, snapshot?, provenance?, meta?`).

`flushFromBridgeState()` (`scripts/persistence/event-export.js`) is **demoted to a manual reconciliation backstop** — it is no longer auto-invoked on state push and is no longer the primary writer. The old `taskLogs` source was dropped.

**Layout:** `runs/events/YYYY-MM/DD.jsonl` (monthly subdirs), one event per line.

**Retention:** OFF by default. Set `EVENTS_RETENTION_DAYS` to a positive number to enable the sweep (0 or unset = never delete).

**Parallel corpus:** LLM-call traces from scheduled agents land in `runs/llm-calls/YYYY-MM/DD.jsonl` (one `LLMCallTrace` per agent run; permanent, not swept) — see `docs/training-data.md`.

**Record shape** (one JSONL line):

```json
{ "schemaVersion": 1, "id": "evt_...", "ts": "2026-05-15T10:00:00Z", "seq": 42, "actor": "user", "entity": { "type": "task", "id": "...", "name": "..." }, "action": "task.completed", "diff": {}, "snapshot": {}, "provenance": {}, "meta": {} }
```

(Canonical shape is `TelemetryEvent` in `src/lib/telemetry/types.ts`.)

Tests: `scripts/__tests__/event-export.test.mjs` (covers the `flushFromBridgeState` backstop — nested-path read, dedup, retention-off default).

See `docs/training-data.md` "Live sources" §5–7 for the training-pipeline angle.

## Removed event surfaces

- `eventMemories` summary writer — frozen with the AI Hub
- `aiAnalysisHistory` writer — frozen; field still exists but no writers
- `rewardNarrative` payload (was a sub-field on quest/season completion events) — removed in v1.0 + v21
- `narrativeProgress` event payload type (was on `PeriodReport`) — removed in PR #49

## Where AI lives now

AI work has moved out-of-process. See `docs/mcp-bridge.md` and `docs/ARCHITECTURE.md` §Services. The only in-app AI path is `analyzeCompletion` for task/quest/season review modals.

Supporting in-app services (`src/services/`):

- **Monitor engine** (`monitor-engine.ts`) — health checks every 10 min. Surfaced via the global `StatusIndicator` in `AppHeader` (`src/components/layout/AppHeader.tsx:13,148`), not inside the Reflection tab. Uses `observation-engine.ts` + `orchestrator-service.ts` + `planning-snapshot.ts`.
- **System monitor** (`system-monitor.ts`) — forwards monitor interventions to the bridge.
- **Review agents** (`scripts/agents/review-agent.ts`, pm2 cron 20:00 / 21:00) — draft daily/weekly reviews into the journal store. Run out-of-process. Migrated to **DeepSeek** in Foundation B: call the bridge `/ai/deepseek/query` route, then stamp the returned `traceId` onto the pushed draft (every run captured to `runs/llm-calls/`).
