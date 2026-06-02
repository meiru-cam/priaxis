# Progress Propagation

Last updated: 2026-05-19.

Describes the upward progress propagation rules: Task → Quest → Season. The Chapter layer was flattened out of the live data model (chapter-level progress functions were removed from `progress-slice.ts`); only vestigial `chapterId` fields remain on some types. Future cleanup tracked under the v2.0 GameData rebuild — see `docs/ROADMAP.md`.

## Hierarchy

1. **Season** (life phase, 3–12 months)
2. **Quest** (project / mission, 1 week – 3 months)
3. **Task** (atomic action)

Key associations:
- `Task.linkedMainQuestId`
- `Quest.seasonId`

## Formulas

### Task → Quest

Implementation: `src/stores/slices/progress-slice.ts` — `recalculateQuestProgress`.

1. Find all tasks linked to the quest (both active `customTasks` and `archivedTasks`).
2. Deduplicate by `task.id`.
3. Calculate:

   ```
   Quest.autoProgress = round(completedTasks / totalTasks * 100)
   ```

4. Update `progressTracking`: `linkedTasksCount`, `completedTasksCount`, `autoProgress`.
5. Final `Quest.progress`:
   - If `progressTracking.mode === 'manual'` — keep manual value.
   - Otherwise — use `autoProgress`.

No linked tasks = no modification.

### Quest → Season

Implementation: `src/stores/slices/season-slice.ts` (read-time computation, no dedicated `recalculateSeasonProgress` function).

Season progress is computed at render time as the average of quest progress across the season's active + completed quests. See `docs/tabs/season.md` for the exact display formula and edge cases. No persisted `Season.progress` field is recalculated as part of `propagateProgressUp`.

### Upward Propagation

Implementation: `src/stores/slices/progress-slice.ts` — `propagateProgressUp(taskId)`.

On task change:
1. Find the task.
2. If it has `linkedMainQuestId`, call `recalculateQuestProgress` on that quest.

Season-level progress refreshes follow from quest progress at read time; there is no separate season recalculation step.

### Batch Recalculation

- `recalculateAllQuestProgress()` — re-runs `recalculateQuestProgress` for every quest. Triggered after data import, migration, full progress correction.
- `refreshTaskImportance()` — re-derives task importance from linked quest/season state.

There is no `recalculateAllChapterProgress` or `recalculateChapterProgress` — those were removed when the chapter layer was flattened out of the live model.

## Edge Cases

1. Archived tasks still count toward quest progress (if completed).
2. No linked tasks = quest progress unchanged (not zeroed).
3. Manual quest-progress mode: task completion updates `autoProgress` tracking but does not overwrite `quest.progress`.
4. Quests with no linked tasks contribute their explicit `Quest.progress` (manual or 0) to the season average.

## Code Entry Points

- Quest recalculation: `src/stores/slices/progress-slice.ts`
- Hierarchy status (locked/active/completed): `src/lib/hierarchy-status.ts`
- Season display math: `src/features/season/` (see `docs/tabs/season.md`)
