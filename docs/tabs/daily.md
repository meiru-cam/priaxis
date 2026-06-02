# Daily Tab (`/daily`)

## Entry Points

- Page: `src/features/daily/DailyPage.tsx`
- Layout (top to bottom): page header → inline Quick Add strip → DailyStatsRow → 2-column grid → More Views accordions

## Layout

- **Quick Add strip** — inline form (name · type · deadline · linked quest · linked season) at the top of the page. Chapter linking was removed when the chapter layer was flattened.
- **DailyStatsRow** — four tiles (Active Quests · Tasks Done Today · Pomos · Avg Season Progress). Tasks-Today denominator includes overdue tasks.
- **Left column**
  - **Time Utilization** accordion — manual time-allocation chart + ActivityWatch usage chart, default closed.
  - **TasksTodayPanel** — wraps the active task view. View toggle: 📊 Eisenhower matrix · 🧮 Effort × Impact · 📋 List. Each cell of the 2×2 matrices locks to 400px; the List view caps at 800px to match the matrix footprint. List sorts pending tasks by quadrant (Q1 → Q4), pin as tiebreaker.
- **Right column**
  - **PomodoroInlineCard** — non-floating timer that shares state with the floating widget (same Zustand store).
  - **HabitsPanel** — clickable rows; first click checks in for today, second click reverses (via `backfillHabit`). Done state shows green ✓ check + dimmed row, and the row sinks to the bottom of the panel (stable-sorted by today's done state; resets to default order at local midnight when `todayKey` rolls over). 7-day mini-heat to the right. Inline "Manage" button opens the habit-management modal. Post-v22 this panel covers both daily and non-daily cadences — the old `RecurringTasksPanel` was removed when `RecurringTask` was merged into `Habit`.
  - **RewardsListPanel** — groups duplicate available rewards (e.g. `Eat dumplings ×4`), max 3 rows, "View all N rewards →" toggles the rest in place. Click row to redeem one from the group.
  - **AutoDraftStatus** — shows whether a daily-review draft is queued / running / ready, with a click-through to open the relevant modal.
- **More Views** (bottom accordions) — Locked Tasks · Archived Tasks (with paginated list + Clear button inside the body).

## Components

| Component | Purpose |
|-----------|---------|
| `DailyPage.tsx` | Page shell + quick-add form + modal stack |
| `DailyStatsRow.tsx` | 4-tile stat grid |
| `TasksTodayPanel.tsx` | Task-view wrapper with view-toggle controls |
| `MatrixView.tsx` | 2×2 Eisenhower grid, 400px row tracks, scroll inside cells |
| `EffortImpactMatrix.tsx` | 2×2 Effort × Impact grid, same sizing |
| `TaskList.tsx` | List view, max-height 800px, scrolls internally |
| `TaskItem.tsx` (+ `TaskItem.styles.ts`, `TaskItem.utils.ts`) | Single task card; title row + metadata row (CategoryBadge + Nm time hint), checkbox, pin, quick-pomodoro, expand |
| `PomodoroInlineCard.tsx` | Non-floating timer card |
| `HabitsPanel.tsx` | Click-to-toggle habit rows + Manage. Replaces the former RecurringTasksPanel post-v22. |
| `RewardsListPanel.tsx` | Grouped reward list with view-all toggle |
| `AutoDraftStatus.tsx` | Daily review draft status surface |
| `JournalCardGrid.tsx`, `DailyJournalFormFields.tsx` | Daily-success journal capture |
| `MoreViewsAccordion.tsx` | Wrapper for the bottom collapsible sections |
| `LockedTaskList.tsx` | Locked/unavailable task list (More Views) |
| `ArchivedTaskList.tsx` | Archived-task list with pagination |
| `TaskFormModal.tsx` | Task create/edit form |
| `TaskReviewModal.tsx` | Post-completion review |
| `TaskModalReviewWorkbench.tsx` | Review workbench inside modal |
| `DailySuccessModal.tsx` | Celebration on completion |
| `TimeAllocationChart.tsx` | Manual time-allocation chart |
| `ActivityWatchUsageChart.tsx` | ActivityWatch integration chart |

## State Sources

- `useGameStore` — tasks, archived tasks, mainQuests, activeSeasons (note: the store exposes `activeSeasons`, not `seasons`), habits, rewardPool. The legacy `recurringTasks` array was removed by v22.
- `usePomodoroStore` — shared pomodoro timer state (inline card and floating widget share this).

## Linked Mechanics

- Task category resolved transitively: `linkedSeasonId` → `linkedMainQuestId` → quest's season. (The `linkedChapterId` field still exists on some types post-flatten but is not part of the active resolution chain.) Habit-sourced check-ins display `Habit`. Renders as a kit-spec `b-xs` colored badge under the task title.
- Quadrant badges (Q1/Q2/Q3/Q4) prefix the task name in the List view; matrix views place tasks by quadrant directly.
- Task completion triggers the review flow and feeds reflection summaries.
- Habit check-in via `checkInHabit`; undo via `backfillHabit(id, today, false)`. Non-daily-cadence habits (formerly RecurringTask) only surface in the panel on their scheduled days — see v1.9 in `docs/ROADMAP.md`.
