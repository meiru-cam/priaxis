# Quest Tab (`/quest`)

## Entry Points

- Page: `src/features/quest/QuestPage.tsx`
- Components: `QuestList`, `QuestCard`, `QuestFormModal`, `QuestReviewModal`

## Current Implementation

- Quest create, edit, archive, restore
- Importance filtering (high/medium/low)
- Create tasks directly under a quest
- Quest review on completion (satisfaction, summary)

## State Sources

- `useGameStore.mainQuests`
- `useGameStore.customTasks`
- `useGameStore.archivedMainQuests`

## Hierarchy

- Quests are linked to a season via `Quest.seasonId`. (The legacy `linkedChapterId` field exists on some types post-flatten but is not part of the active linkage chain.)
- Quest progress propagates upward to season display status.
- See `progress-propagation.md` for formulas.
