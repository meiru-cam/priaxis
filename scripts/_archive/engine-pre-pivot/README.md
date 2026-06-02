# engine-pre-pivot (archived 2026-05-19)

This directory holds the dead half of the former `scripts/engine/` decision layer. The live half (personalization for the harness suggest pipeline) moved to `scripts/harness/personalization.ts` in the same change.

## What's here

- `game-master.ts` — detected epoch transitions (rebalance / dormancy / pattern shift) by analyzing weekly rollups + KG nodes + completed seasons.
- `epoch-types.ts` — `Epoch`, `EpochTrigger`, `EpochProposal`, `RewardProposal` (and the `EpochTriggerType` union). Extracted from the original `scripts/engine/types.ts`.

## Why it's archived, not deleted

The trigger heuristics here (when does a season-shift count as a new epoch? when is a life area dormant?) are reusable shape even though the `Epoch` data model is gone. If the **v2.0 GameData rebuild** (see `docs/ROADMAP.md`) reintroduces some notion of seasonal-shift detection — for the forecaster or for KG-driven suggestion biasing — start here rather than re-deriving the heuristics.

## Status

Not imported by any live code. Not in any active tsconfig path (no test runs against it). If a future agent grep-finds `Epoch` and assumes it's live: it isn't.
