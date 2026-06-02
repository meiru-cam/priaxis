# Training data

Inventory of every log source destined for personalized-model training. For each: what it captures, where it lives, retention, and export pipeline.

The destination format is JSONL (one record per line), keyed by ISO timestamp. Training builds (SFT, DPO) consume from `runs/` (raw) and write to `training-data/` (gitignored, ready for upload).

Canonical paths in `scripts/shared/paths.ts` (`runsDir`, `trajectoriesDir`, `councilSessionsDir`, etc.).

## Live sources

### 1. Council sessions (`runs/council-sessions/*.jsonl`)

- **Purpose:** Wisdom Council conversations — mentor persona answers to user prompts. Used for **SFT** (instruction tuning).
- **Producer:** CLI Council flow writes a JSONL line per conversation message to the bridge, which appends to disk. (No in-app Council UI — the Council module was removed in v0.4; the JSONL pipeline kept for future CLI work.)
- **Schema:** `CouncilSession { sessionId, mentorId, messages: CouncilSessionMessage[] }` (`scripts/training/types.ts`).
- **Retention:** unbounded on disk; gitignored.
- **Export:** `scripts/training/collect-council.ts` → SFT examples (`one per user→assistant pair`, errors filtered, min-turns gate). Driven by `scripts/training/export.ts`.

### 2. Harness trajectories (`runs/trajectories/*.jsonl`)

- **Purpose:** End-to-end harness runs (feature spec → impl → review → outcome). Used for **DPO** (preference pairs) and **GRPO**.
- **Producer:** `scripts/harness/` writes trajectory entries with proposal + outcome + retention signal.
- **Schema:** `TrajectoryEntry` (in `scripts/harness/trajectory.ts`), `DPOPair` (in `scripts/training/types.ts`).
- **Retention:** unbounded; gitignored.
- **Export:** `scripts/training/export.ts` → DPO pairs. The `retention_7d` signal is backfilled by `backfill-retention.ts` based on whether the harness branch was merged.

### 3. Claude Code session JSONLs (`~/.claude/projects/<hash>/*.jsonl`)

- **Purpose:** Conversation transcripts between the user and Claude Code (coach / review / plan / priaxis-mcp / code tags). Used for **SFT** of the personalized coach.
- **Producer:** Claude Code itself (managed outside the app).
- **Schema:** Claude Code's session format. `scripts/training/extract-sessions.ts` parses these into `ConversationSession`, strips command wrappers and system-reminders, classifies by tag.
- **Retention:** Claude Code's default (managed by the CLI).
- **Export:** `npx tsx scripts/training/build-coach-sft.ts` → `training-data/coach-sft-v1.jsonl`. Filters: min-chars, error responses, ≥1 clean user→assistant turn.

### 4. Reward redemption history (`rewardPool` in persisted store)

- **Purpose:** Captures what rewards the user creates, which they actually redeem, when, and from which source entity. **Better signal than freeform action logs** for training a personalized reward-suggestion system: structured (verb / object / quantity / unit), provenance (sourceType, sourceId, sourceTaskName), and outcome (redeemedAt vs left available).
- **Producer:** `title-reward-slice` (`addRewardSticker`, `redeemRewardSticker`).
- **Schema:** `RewardSticker { id, rawText, verb, object, quantity?, unit?, emoji?, sourceType, sourceId?, sourceTaskName?, status, createdAt, redeemedAt? }` (`src/types/task.ts`).
- **Storage today:** localStorage only (`priaxis:game`; legacy `earthOnlineDataV3` is copied into this key by the namespace migration). Pushed to bridge snapshot via `state-exporter.ts`.
- **Retention today:** unbounded in localStorage; bridge snapshot rotates on each push.
- **Export pipeline:** Not yet wired. Today's only sink is the bridge snapshot, which is overwritten. **Action item:** wire a daily flush to `runs/rewards/` for archival.

### 5–7. Behavioral events (Foundation A — `runs/events/`)

- **Purpose:** Single behavioral-event corpus across task / quest / season / habit / reward / review lifecycles.
- **Primary writer:** `recordEvent()` (`src/lib/telemetry/record-event.ts`) — on every emit it does a fire-and-forget `POST /api/telemetry` to the bridge, which appends ONE JSONL line synchronously via `scripts/persistence/event-log.js` (`appendEvent`). It is the SOLE automatic writer of the corpus. (The old `taskLogs` source was dropped.)
- **Backstop:** `flushFromBridgeState()` (`scripts/persistence/event-export.js`) is now only a manual reconciliation utility — it is no longer auto-invoked on state push.
- **Export path:** `recordEvent` → `POST /api/telemetry` → `runs/events/YYYY-MM/DD.jsonl` (monthly subdirs).
- **Retention:** OFF by default. `EVENTS_RETENTION_DAYS` (0 or unset = never delete) enables the sweep when set to a positive number.

## `runs/events/` layout

```
runs/
└── events/
    └── 2026-05/
        ├── 13.jsonl
        ├── 14.jsonl
        └── 15.jsonl
```

Each line is a canonical `TelemetryEvent` (`src/lib/telemetry/types.ts`):

```json
{ "schemaVersion": 1, "id": "evt_...", "ts": "2026-05-15T10:00:00Z", "seq": 42, "actor": "user", "entity": { "type": "task", "id": "t1", "name": "Read 30m" }, "action": "task.completed", "diff": {}, "snapshot": {}, "provenance": {}, "meta": {} }
```

Field reference:

- `schemaVersion` — corpus schema version.
- `id` — event id.
- `ts` — ISO timestamp (UTC).
- `seq` — monotonic per-actor sequence.
- `actor` — who emitted (e.g. `user`, an agent).
- `entity` — `{ type, id, name }` for the affected entity.
- `action` — event type (e.g. `task.completed`).
- `diff?` / `snapshot?` / `provenance?` / `meta?` — optional context.

## `runs/llm-calls/` layout (Foundation B — LLM-call corpus)

The parallel sibling of `runs/events/`: one `LLMCallTrace` record per agent **run**, written by `scripts/ai/llm-capture.js` (`buildTrace()` / `appendTrace()`) for every run through the bridge `/ai/deepseek/query` route. Append-only, monthly subdirs, **permanent** (not swept).

```
runs/
└── llm-calls/
    └── 2026-05/
        └── 15.jsonl
```

Each `LLMCallTrace` carries: `schemaVersion, traceId, ts, agent` (e.g. `review-agent:weekly`), `provider` (`'deepseek'`), `model`, `input{systemPrompt?, messages, contextRef?}`, `steps[]{index, requestMessages, responseText, toolCalls, finishReason, usage, latencyMs}`, `output{text}`, `verdict` (always `null` for now — reserved for a future verdict-join), `durationMs`, `langfuseTraceId?`.

**Verdict-join (future):** `review-agent` stamps the `traceId` onto the review draft it pushes. A future pipeline will pair the captured AI draft with the user's accept / edit / reject to produce labeled training pairs.

## Caveats

- **Fire-and-forget telemetry.** `recordEvent` POSTs to `/api/telemetry` without awaiting; an offline/unreachable bridge drops the event for the corpus (the in-memory UI rings still update). `flushFromBridgeState` can be run manually as a reconciliation backstop.
- **Day bucketing uses UTC slice.** Events near local midnight may land in the next day's file in the user's local timezone. The `ts` field is preserved verbatim; downstream training jobs can re-bucket by local tz.

## SFT / DPO export targets

`training-data/` (gitignored, repo root):

- `coach-sft-v1.jsonl` — built by `build-coach-sft.ts` from Claude Code sessions
- `council-sft-v1.jsonl` — built by `collect-council.ts` from Council sessions
- `harness-dpo-v1.jsonl` — built by `export.ts` from trajectories
- *(planned)* `events-sft-vN.jsonl` — derived from `runs/events/**/*.jsonl`. The disk archive is in place; no exporter written yet.
- *(planned)* AI-draft DPO pairs — from the `runs/llm-calls/` corpus joined to user accept/edit/reject via `traceId` (the verdict-join). Capture is live; the join + exporter are not written yet.

Format: standard SFT (`{ messages: [...] }`) and DPO (`{ chosen, rejected }`) shapes.

## See also

- `scripts/README.md` §training/ — pipeline details
- `scripts/training/types.ts` — schema types
- `docs/mcp-bridge.md` §"Storage on disk" — disk layout under `runs/`
