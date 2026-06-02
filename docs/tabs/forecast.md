# Forecast Tab (`/forecast`)

Metaculus-style probability board: agent-generated forecasts for habits, tasks, quests, and seasons. Replaces the older epoch/world-engine narrative (removed in v16 migration).

## Entry Points

- Page: `src/features/forecast/ForecastPage.tsx` → renders `ForecastBoard.tsx`
- Spatial view: `TrajectoryMap.tsx` (Y = likelihood, X = horizon today→12mo, circle markers, high-swing outer ring, "you are here" pulse)
- Detail modal: `ForecastDetailModal.tsx`
- Question panels: `ForecastQuestionPanels.tsx` (Open / Resolved tabs, two-up card grid, sorted by swing)
- KG right rail: `KnowledgePanel.tsx` (values, goals, patterns, filtered `KGReviewPanel`)
- Calibration ring overlay: `CalibrationRing.tsx`

## Where forecasts come from

The board is fetched from the local runtime data directory through the bridge:

```
<repo>/runs/forecasts/board.json
```

via `GET /api/game/forecasts/board`.

The JSON is written by the agent `scripts/agents/forecast-board-agent.ts`, which runs on a cron schedule via pm2 (`forecast-board-agent`, normally stopped between firings). It reads game state from the bridge, queries Claude, and writes the board to `runs/forecasts/`. The UI can patch user estimates and resolutions back into the same file through bridge endpoints:

- `PATCH /api/game/forecasts/:id/user-estimate`
- `PATCH /api/game/forecasts/:id/resolution`

## Local helpers (in `src/features/forecast/`)

| File | Purpose |
|---|---|
| `compute.ts` | Derive board view-model from raw JSON |
| `describe.ts` | Human-readable description strings per item |
| `forecast-category.ts` | Group/sort by category |
| `forecast-grouping.ts` | Goal/type grouping for question panels |
| `timeline-utils.ts` | X-axis horizon math + forecast-to-entity matching helpers |
| `calibration.ts` | Brier-score / calibration math |

## State

- `useGameStore.mainQuests`, `customTasks`, `habits`, and `seasons` for contextual grouping and map coloring.
- Runtime board JSON fetched via `useBridgeJSON('/api/game/forecasts/board')`.

No persisted forecast state in the game store — `runs/forecasts/board.json` is the source of truth.

## i18n

All copy lives under the `forecast.*` namespace in `src/lib/i18n/translations.ts`.

## Deferred work

- F8 calibration tuning — deferred 2026-04-29 pending entity-model refinement. See `docs/superpowers/plans/2026-04-29-forecast-f8-calibration.md`.
- Forecast Phase B — see `docs/superpowers/specs/2026-05-14-forecast-phase-b-design.md`.
- Possible merge into Reflection tab — queued 2026-05-14.
