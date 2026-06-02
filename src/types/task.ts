/**
 * Task Types - Custom Tasks, Main Quests, Recurring Tasks
 */

// Task effort levels (time-based tiers)
export type Effort = 'quick' | 'medium' | 'long';

// Task types
export type TaskType = 'creative' | 'tax' | 'maintenance';

// Link types for tasks
export type LinkType = 'mainQuest' | 'chapter' | 'season' | 'none';

// Lifecycle status shared by Season, Chapter, and MainQuest.
// CustomTask uses its own narrower enum ('todo' | 'in_progress' | 'completed').
export type LifecycleStatus = 'active' | 'paused' | 'completed' | 'archived' | 'locked';

// Progress tracking mode
export type ProgressMode = 'hybrid' | 'auto' | 'manual';

// Progress type
export type ProgressType = 'percentage' | 'custom';
export type RewardVerb = 'eat' | 'drink' | 'buy' | 'watch' | 'play' | 'rest' | 'other';

export interface ReviewDetails {
  completedChallenges?: string[];
  whatWentWell?: string[];
  whatCouldImprove?: string[];
  adjustmentPlan?: string;
  note?: string;
  actualTimeMinutes?: number;
  actualEnergy?: number;
}

export interface RewardSticker {
  id: string;
  rawText: string;
  verb: RewardVerb;
  object: string;
  quantity?: number;
  unit?: string;
  emoji?: string;
  /**
   * Discriminated ID of the entity that produced this sticker. Pairs with
   * `sourceType` ('task' → CustomTask.id, 'quest' → MainQuest.id,
   * 'chapter' → Chapter.id, 'season' → Season.id). 'daily' stickers have
   * no `sourceId`. Legacy per-type fields were removed at persist v15.
   */
  sourceId?: string;
  sourceTaskName?: string;
  sourceType?: 'task' | 'quest' | 'chapter' | 'season' | 'daily';
  status: 'available' | 'redeemed';
  createdAt: string;
  /** ISO timestamp of when the user clicked "I did it" in real life. Set on redeem. */
  redeemedAt?: string;
  x: number;
  y: number;
  rotation: number;
  zIndex: number;
}

/**
 * Custom Task (Daily task)
 */
export interface CustomTask {
  id: string;
  name: string;
  description?: string;
  completed: boolean; // Deprecated: Use status === 'completed'
  status: 'todo' | 'in_progress' | 'completed';
  createdAt: string;
  startedAt?: string;
  completedAt?: string;

  // Link relations
  linkType: LinkType;
  linkedMainQuestId?: string;
  linkedSeasonId?: string;
  seasonId?: string;

  // Four-dimensional attributes
  important: boolean;
  urgency?: string | null;
  effort: Effort;
  taskType: TaskType;

  // Time management
  deadline?: string;

  // Resource costs
  estimatedCosts?: {
    energy?: number;
    time?: number;
  };
  actualCosts?: {
    energy?: number;
    time?: number;
  };

  // Pomodoro tracking
  pomodoroCount?: number;

  // UI state
  pinned?: boolean;

  // Linked Quest ID (backward compat alias)
  linkedQuestId?: string;

  // Definition of Done / Subtasks
  checklist?: ChecklistItem[];

  // SMART Fields
  context?: string; // (S) Start State / Background
  motivation?: string; // (T) Why this matters — free text, NOT parsed for rewards
  reward?: string;     // Parseable reward text fed to Reward Board (e.g. "drink 1 coffee"). See src/lib/reward-parser.ts
  attainable?: string; // (A) Resources / Feasibility

  // Review
  review?: string;
  reviewSatisfaction?: number;
  reviewDetails?: ReviewDetails;
}

export interface ChecklistItem {
  id: string;
  text: string;
  completed: boolean;
}

/**
 * Main Quest (副本)
 */
export interface MainQuest {
  id: string;
  title: string;
  description?: string;
  createdAt: string;

  // Progress tracking
  progressType: ProgressType;
  progress: number;
  progressCurrent?: number;
  progressTotal?: number;
  progressUnit?: string;

  // SMART progress tracking (v5.0)
  progressTracking?: {
    mode: ProgressMode;
    linkedTasksCount: number;
    completedTasksCount: number;
    autoProgress: number;
    manualProgress: number;
    lastAIQualityCheck?: string;
    aiQualityScore?: number;
  };

  // Status management
  status: LifecycleStatus;
  pauseInfo?: {
    reason: string;
    pausedAt: string;
    progressSnapshot: number;
    remainingDays?: number;
  };
  completedAt?: string;

  // Time management
  unlockTime?: string;
  deadline?: string;
  startDate?: string;
  important: boolean;

  // Season relations
  seasonId?: string;

  // Rewards
  rewardTitle?: string; // Title unlocked upon completion
  rewardXP?: number;    // XP reward upon completion

  // SMART Fields (v5.1)
  context?: string; // (S) Start State / Background
  motivation?: string; // Free text — why this matters. NOT parsed.
  reward?: string;     // Parseable reward text fed to Reward Board. See src/lib/reward-parser.ts
  attainable?: string; // (A) Resources / Feasibility
  definitionOfDone?: string; // (M) Definition of Done

  /** 1–3 personal-skill registry names tagged by the bridge classifier.
   *  Empty / undefined until the first /classify-quest-skills call succeeds. */
  skills?: string[];

  // Review
  review?: string;
  reviewSatisfaction?: number;
  reviewDetails?: ReviewDetails;
}

/**
 * Season (主线)
 */
export interface Season {
  id: string;
  name: string;
  description?: string;
  category: string;
  /** Multi-value badges for this season (one or more of: career, curiosity, connect, finance, adventure).
   *  Replaces single-string `category` going forward. Always populated from v17 onward;
   *  migration seeds with [category]; new seasons require >= 1 value.
   *  v18 renamed 'explore' → 'curiosity' and added 'adventure' as a 5th value.
   *  `category` is still written as `values[0]` for back-compat until Phase 5b. */
  values: string[];
  startDate: string;
  endDate?: string;
  status: LifecycleStatus;
  // level / experience were dropped in v23b (not recomputed) — season progress
  // is quest-based via getSeasonProgress (src/lib/season-progress.ts).
  createdAt: string;
  completedAt?: string;

  // Rewards
  rewardTitle?: string;
  rewardXP?: number;

  important?: boolean;

  /** Single-emoji crest shown on the SeasonCard. Falls back to value-derived default. */
  emoji?: string;

  // SMART Fields
  context?: string;
  motivation?: string; // Free text — why this matters. NOT parsed.
  reward?: string;     // Parseable reward text fed to Reward Board. See src/lib/reward-parser.ts
  attainable?: string;

  // Review
  review?: string;
  reviewSatisfaction?: number;
  reviewDetails?: ReviewDetails;
}

/**
 * Category (for organizing seasons)
 */
export interface Category {
  id: string;
  name: string;
  nameEn?: string;
  icon: string;
  color: string;
}

/**
 * Archived Task
 */
export interface ArchivedTask extends CustomTask {
  archivedAt: string;
  archiveReason?: string;
}

/**
 * Task Log Entry
 */
export interface TaskLog {
  type: 'create' | 'complete' | 'update' | 'delete' | 'archive';
  task: {
    id: string;
    name: string;
  };
  timestamp: string;
  review?: string;
  reviewSatisfaction?: number;
  details?: Record<string, unknown>;
}

/**
 * Weekly Goal - 周度目标
 */
export interface WeeklyGoal {
  id: string;
  name: string;
  description?: string;
  progress: number; // 0-100
  status: 'active' | 'completed' | 'cancelled';
  weekStartDate: string; // ISO 周一日期
  deadline: string; // 默认周日
  createdAt: string;
  completedAt?: string;
  linkedTasks?: string[]; // 关联的 customTask IDs
  linkedQuestIds?: string[]; // 关联的 MainQuest IDs
  important: boolean;
}

/**
 * Habit Completion History Entry
 */
export interface HabitCompletionEntry {
  count: number; // 当天完成次数
  timestamps: string[]; // 每次打卡时间
}

/**
 * Habit - 习惯养成
 */
export interface Habit {
  id: string;
  name: string;
  description?: string;
  emoji?: string;

  // 频率设定
  frequencyType: 'daily' | 'weekly';
  targetPerDay?: number; // daily: target check-ins per day
  // Weekly target: either pick specific days (daysOfWeek) — target is implicit length —
  // or pick "any N days/week" (targetDaysPerWeek). When daysOfWeek is set, that wins.
  daysOfWeek?: number[]; // 0–6 (Sun=0). Only meaningful when frequencyType==='weekly'.
  targetDaysPerWeek?: number;

  // Cost / sizing — single enum reused from CustomTask.effort
  effort?: Effort;

  // 追踪
  // streak / longestStreak / totalCompletions removed in v23b — all three are
  // derived from completionHistory on read (deriveHabitStats / computeStreaksForHabit).
  completionHistory: {
    [date: string]: HabitCompletionEntry; // YYYY-MM-DD
  };

  // 元数据
  createdAt: string;
  active: boolean;
  archivedAt?: string;
  seasonId?: string;
  chapterId?: string;

  // Optional active window (formerly RecurringTask.startDate/endDate)
  startDate?: string; // YYYY-MM-DD
  endDate?: string;   // YYYY-MM-DD

  // 120-day challenge / equip system
  challengeStartDate?: string;
  challengeRound?: number;
  challengeWindow?: number;
  challengeTarget?: number;
  challengeCarryOver?: number;
  equipped?: boolean;

  // Reminders
  reminderTime?: string; // HH:mm local time
  lastReminderDate?: string; // YYYY-MM-DD
}
