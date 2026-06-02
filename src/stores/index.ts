// src/stores/index.ts
//
// Barrel export for all Zustand stores. Import stores from here rather
// than from individual files to maintain consistent public API.

export { useGameStore } from './game-store';
export { usePomodoroStore, usePomodoroTime, usePomodoroProgress } from './pomodoro-store';
export { useUIStore, useEffectiveTheme, useVisibleTabs } from './ui-store';
export { usePlannerStore } from './planner-store';
export { useJournalStore } from './journal-store';
export { useKGStore } from './kg-store';
