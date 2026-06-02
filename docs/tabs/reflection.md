# Reflection Tab (`/reflection`)

Multi-period reflection surface. Replaces the old Weekly tab — Weekly was merged in as the Week pane of a 4-pane period switcher (PR #42).

## Entry Points

- Page: `src/features/reflection/ReflectionPage.tsx`
- Period switcher: `components/PeriodSwitcher.tsx` (Week / Month / Quarter / Year)
- Panes: `panes/WeekPane.tsx`, `MonthPane.tsx`, `QuarterPane.tsx`, `YearPane.tsx`
- Shared components:
  - `DayTile.tsx` — single day cell on the Week pane
  - `ReportCard.tsx` — text-based summary card. Distinguishes "no report" from "empty narrative" (PR #59).
  - `ReviewModal.tsx` — write/edit a structured review for the current period (Option C redesign shipped in PR #58)
  - `SavedItemsSection.tsx` — collapsible list of past reviews + journal entries
  - `SeasonProgressStrip.tsx` — top-of-pane season progress
  - `QuestProgressSidebar.tsx` — sidebar showing quest movement in the period
  - `ValueAllocationChart.tsx` — value/category time pie
  - `ValueArcHeatmap.tsx` — value-keyed arc heatmap (used on Quarter/Year panes)
- Daily entry modal: re-uses `DailySuccessModal` from `features/daily/`
- Period URL state: `?period=week|month|quarter|year&date=YYYY-MM-DD` via `react-router-dom`

## State

- `useJournalStore.reviews` — bucketed by period (`day`, `week`, `month`, `quarter`, `year`)
- `useJournalStore.reviewDrafts` — pending review drafts
- `useGameStore.events` — historical event feed (read by Year/Quarter panes for the arc heatmap)
- `useGameStore.customTasks` / `archivedTasks` — completion stats
- `useGameStore.activeSeasons` — value/category breakdown

## Date handling

All "today" / month-bound math uses local-timezone keys (`dateKeyFor`, `prevDateKey`, `nextDateKey` in `lib/reflection-period.ts`). UTC-based date math was fixed in PR #47.

## Period switcher source-of-truth

URL is authoritative. `ui-store` no longer drives the period selector — Reflection reads/writes `?period=` and `?date=` directly so deep-linking works.

## Notes

- Weekly goals are still tracked (`useGameStore.weeklyGoals`) and rendered inside the Week pane.
- Weekly pomos fall back to per-task `pomodoroCount` when the per-day history isn't available (PR #48).
