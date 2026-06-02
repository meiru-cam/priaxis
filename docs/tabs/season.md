# Season Tab (`/season`)

Top-level life-phase view. A Season holds Quests; Quests hold Tasks. The Chapter layer was flattened out of the live data model (May 2026); vestigial `chapterId` fields are slated for v2.0 cleanup.

`/command-center` redirects here. `/quest` is its own live route.

## Entry Points

- Page: `src/features/season/SeasonPage.tsx`
- Toolbar: `SeasonToolbar` (view toggle + value-filter chips)
- Views (toggled via `season.viewMode` in localStorage):
  - **Story map** — `SeasonStoryMap` + `SeasonStoryLane` + `QuestNode` (procedural SVG lane with 6-state quest nodes)
  - **Card grid** — `SeasonGrid` + `SeasonCard`
  - **Timeline** — `SeasonTimelineView`
- Modals:
  - `SeasonWizardModal` (single-page wizard; split into `SeasonWizardModal.tsx` + `.styles.ts` + `.utils.ts` + `SeasonWizardSteps/`)
  - `SeasonReviewModal` (active → completed)
  - `CategoryManagerModal` (manage Season values/categories)
  - `QuestFormModal` (shared from `features/quest/`)
- Sticky strips:
  - `SeasonHabitStrip` + `HabitChipExpanded` (covers both daily and non-daily cadences post-v22; the standalone `RecurringChipExpanded` is gone)
  - `SkillTicker` — reads `skill.xp.v2` weekly deltas from `personalSkills`
- Banners:
  - `BackfillBanner` — fires once per `quests.backfilled` event on first hydration
  - `LockedSeasonsSection` — collapsible group for seasons with unlock dates in the future

## State

- `useGameStore.activeSeasons` / `seasonHistory`
- `useGameStore.mainQuests` / `archivedMainQuests`
- `useGameStore.habits` (consumed by the sticky strip; the legacy `recurringTasks` array was removed by the v22 migration)
- `useGameStore.personalSkills` (consumed by `SkillTicker`)

## Status

Effective status (locked / active / completed / overdue_*) is computed by `src/lib/hierarchy-status.ts`, not stored. Locked seasons render dimmed with a lock badge (PR `f6f78a2`).

## Progress propagation

- Quest progress = completed linked tasks / total linked tasks (`recalculateQuestProgress`)
- Season progress = average quest progress across active + completed quests

See `docs/progress-propagation.md` for edge cases.

## Lifecycle

- Active → completed transition fires `fireSeasonCompletionEffects`: unlocks an auto-generated title (using `generateAutoLoreTitle` with `loreProfile.preferredTone`) and emits the season-completion event to both `gameStore.events` and `plannerStore.eventStream`.
- Same hook runs on bridge-patch ingestion (`useBridgePatchListener`) so CLI/MCP-driven completions get the same effects.
- Hard delete on `SeasonHistory` cards is available (PR #44).
