/**
 * Game Data Types - Core data structures
 */

import type {
  CustomTask,
  MainQuest,
  Season,
  Category,
  ArchivedTask,
  TaskLog,
  Habit,
  RewardSticker,
} from './task';
import type { GameEvent } from './event';
import type { ValueTag } from './reflection';

/** Entry in the personal skill registry (capped 12). */
export interface PersonalSkillEntry {
  /** User-facing name — e.g. "Systems Thinking". 1–3 word noun phrase. */
  name: string;
  // totalXP removed in v23b — cumulative XP is now derived from skill.xp.v2
  // events on read (deriveSkillXPMap), never stored on the entry.
  /** ISO timestamp when this skill first entered the registry. */
  createdAt: string;
  /** Optional emoji glyph the classifier may suggest. */
  emoji?: string;
  /**
   * Top-level value this skill rolls up into. Drives the value-allocation
   * charts on the Reflection Quarter/Year panes. Optional because legacy
   * entries pre-date this field; backfill + read-time fallback fill the gap.
   */
  valueTag?: ValueTag;
}

export interface PersonalSkillsState {
  /** Hard cap of 12 entries; ordered by createdAt (insert order). */
  registry: PersonalSkillEntry[];
  /** Marks first-load classifier backfill complete. */
  legacyArchived?: boolean;
  /** Highest valueTag backfill version applied; bump constant to force re-run. */
  valueTagsBackfillVersion?: number;
}

export type BeliefSystemMode = 'default' | 'profile';

export interface BeliefSystemConfig {
  mode: BeliefSystemMode;
  profileBeliefs: string[];
}

export interface LoreProfile {
  worldTheme: string;
  playerArchetype: string;
  taboos: string[];
  preferredTone: 'epic' | 'grounded' | 'playful';
  freeTextLore: string;
  version: number;
}

export interface DailyCompletionSnapshot {
  date: string; // YYYY-MM-DD
  tasksCompleted: number;
  tasksCreated: number;
  completionRate: number;
  frozenAt: string;
  // 'event_rebuild' is legacy-only: retained for historical persisted snapshots;
  // never produced after v23b (computeDailySnapshotFromState always emits 'fallback').
  source: 'event_rebuild' | 'fallback';
}

export interface RestartWindowConfig {
  id: 'restart_jan_1' | 'restart_jun_18';
  monthDay: '01-01' | '06-18';
  label: string;
  enabled: boolean;
}

export interface RestartExecutionLog {
  id: string;
  windowId: RestartWindowConfig['id'];
  windowYear: number;
  executedAt: string;
  isCatchUp: boolean;
}

export interface SeasonArchivePack {
  id: string;
  sourceSeasonId: string;
  sourceSeasonName: string;
  archivedAt: string;
  archiveReason: 'completed' | 'expired_on_restart' | 'dropped';
  achievementRate: number; // 0-100
  completedSummary?: string;
  unfinishedSummary?: string;
  carryForwardIntent?: string;
  restartWindowId?: RestartWindowConfig['id'];
  restartWindowYear?: number;
  successorSeasonId?: string;
  carriedForwardChapterIds?: string[];
  carriedForwardQuestIds?: string[];
}

export interface SeasonLineage {
  id: string;
  fromSeasonId: string;
  toSeasonId: string;
  relation: 'direction_inherited';
  createdAt: string;
}

/**
 * Complete Game Data Structure
 */
export interface GameData {
  // Daily reset marker (drives pomodoro counter + energy reset at day boundary)
  lastReset: string;

  // Custom tasks
  customTasks: CustomTask[];
  archivedTasks: ArchivedTask[];

  // Main quests
  mainQuests: MainQuest[];
  archivedMainQuests: MainQuest[];

  // Habits
  habits: Habit[];
  archivedHabits: Habit[];

  // Task logs (deferred to v23b: recompute from tasks + archive)
  taskLogs: TaskLog[];

  // Skills
  personalSkills: PersonalSkillsState;
  beliefSystem: BeliefSystemConfig;
  loreProfile: LoreProfile;

  // Events
  events: GameEvent[];

  // Resources
  dailyCompletionSnapshots: Record<string, DailyCompletionSnapshot>;

  // Saved rewards
  rewardPool: RewardSticker[];

  // Season system
  activeSeasons: Season[];
  seasonHistory: Season[];
  categories: Category[];
  restartWindows: RestartWindowConfig[];
  restartExecutionLog: RestartExecutionLog[];
  seasonArchivePacks: SeasonArchivePack[];
  seasonLineage: SeasonLineage[];

  /**
   * Text shown when a "meaningful day" daily reward fires.
   * Wired by Task 13's compound-threshold daily reward pipeline.
   */
  dailyRewardText: string;

  /**
   * YYYY-MM-DD of the most recent day that generated a daily reward sticker.
   * Used to prevent double-firing the daily reward within a single calendar day.
   */
  lastDailyRewardDate?: string;
}

/**
 * Default values for initialization
 */
export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'career', name: '🚀 Career', nameEn: 'Career', icon: '🚀', color: '' },
  { id: 'curiosity', name: '🔭 Curiosity', nameEn: 'Curiosity', icon: '🔭', color: '' },
  { id: 'connect', name: '🤝 Connect', nameEn: 'Connect', icon: '🤝', color: '' },
  { id: 'finance', name: '💰 Finance', nameEn: 'Finance', icon: '💰', color: '' },
  { id: 'adventure', name: '🗺️ Adventure', nameEn: 'Adventure', icon: '🗺️', color: '' },
];
