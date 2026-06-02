# Recurring (obsolete — merged into Habit in v1.9)

The `RecurringTask` entity and its `recurring-slice` were merged into `Habit` in v1.9 (migration `v22-merge-recurring-into-habits.ts`, 2026-05-18). The standalone `RecurringPage` had already been removed earlier in the May 2026 cleanup, and there are no `RecurringTask*.tsx` components or `recurringTasks[]` array in the store any more.

Habits now cover what recurring tasks used to:

- **Daily cadence:** the original habit shape (check-in every day, streak counter).
- **Non-daily cadence:** `Habit.daysOfWeek`, `Habit.startDate`, `Habit.endDate`, and `Habit.effort` fields added in v22 model the schedules that `RecurringTask` previously expressed.

Components still live under `src/features/recurring/components/` (`HabitCard.tsx`, `HabitFormModal.tsx`, `HabitList.tsx`) — the directory name predates the merge and has not been renamed.

For the live habit feature, see:

- `src/stores/slices/habit-slice.ts` — habits + check-ins + streaks
- `src/stores/migrations/v22-merge-recurring-into-habits.ts` — the migration that performed the merge
- `docs/tabs/daily.md` — how habits surface on the Daily tab
- `docs/tabs/season.md` — how habits surface on the Season tab strip
- `docs/ROADMAP.md` v1.9 — the migration context

A directory rename and component cleanup are tracked under the v2.0 GameData rebuild.
