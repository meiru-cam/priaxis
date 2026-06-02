// src/types/reflection.ts

import type { Mood } from './mood';

export const REFLECTION_PERIODS = ['day', 'week', 'month', 'quarter', 'year'] as const;
export type ReflectionPeriod = typeof REFLECTION_PERIODS[number];

/** Periods exposed by the Reflection PeriodSwitcher. Excludes 'day' — day-level reflection lives in DailySuccessModal. */
export type ReflectionSwitcherPeriod = Exclude<ReflectionPeriod, 'day'>;

export const VALUE_TAGS = ['career', 'curiosity', 'connect', 'finance', 'adventure'] as const;
export type ValueTag = typeof VALUE_TAGS[number];

/** A single content item inside a Review section. Optionally value-tagged. */
export interface ReviewItem {
  content: string;
  category?: ValueTag;
}

/** User-authored reflection. Same shape across all 5 periods. */
export interface Review {
  id: string;
  period: ReflectionPeriod;
  dateKey: string; // 'YYYY-MM-DD' | 'YYYY-Www' | 'YYYY-MM' | 'YYYY-Qq' | 'YYYY'
  createdAt: string;
  updatedAt: string;
  successes: ReviewItem[];
  gratitude: ReviewItem[];
  adventures: ReviewItem[];
  /** Unexpected changes / uncertainty. Surfaces as forecast-calibration signal in future work. */
  excitements: ReviewItem[];
  affirmation?: string;
  mood?: Mood; // day-level only
  energyLevel?: 'low' | 'medium' | 'high';          // day-level only
  isDraft?: boolean;
  aiGenerated?: boolean;
  draftStatus?: 'pending' | 'reviewed' | 'saved';
}

// ─── Report payload primitives ────────────────────────────────────────────────

export interface QuestRef {
  id: string;
  title: string;
  category?: ValueTag | 'craft';
}

export interface QuestDelta extends QuestRef {
  /** Progress at the start of the period (0–1). */
  startProgress: number;
  /** Progress at the end of the period (0–1). */
  endProgress: number;
  /** endProgress - startProgress (0–1). */
  delta: number;
}

export interface SeasonRef {
  id: string;
  name: string;
  values: ValueTag[];
}

export interface SeasonProgressSnapshot {
  seasonId: string;
  questCompletionPct: number; // 0–1
  daysElapsedPct: number;     // 0–1
  pace: 'ahead' | 'on-pace' | 'behind';
}

export interface ValueAlignmentBreakdown {
  /** Sum of XP per value attributed in the period. Keys are ValueTag. */
  xpByValue: Record<ValueTag, number>;
  /** Same as xpByValue but normalised to 0–1. */
  shareByValue: Record<ValueTag, number>;
  dominantValue: ValueTag;
  underTarget: ValueTag[];
  overTarget: ValueTag[];
  /**
   * XP from events lacking a valid `details.value` tag. Surfaced so chart
   * legends can prompt the user to tag their skills instead of silently
   * dropping the XP. Optional for backward compatibility with inline
   * constructors that don't compute it.
   */
  unassignedXp?: number;
}

export interface ValueArcRow {
  value: ValueTag;
  /** 12 entries, Jan→Dec. Each is XP attributed to this value in that month. */
  monthlyXp: number[];
}

export interface ValueArcData {
  rows: ValueArcRow[];
  /**
   * Year-total XP from events lacking a valid `details.value` tag. Same
   * intent as on ValueAlignmentBreakdown. Optional for backward compat.
   */
  unassignedXp?: number;
}

// ─── Discriminated PeriodReport ───────────────────────────────────────────────

interface ReportBase {
  id: string;
  period: ReflectionPeriod;
  dateKey: string;
  generatedAt: string;
  /** LLM-written prose summary. */
  narrative: string;
}

export interface DayReport extends ReportBase {
  period: 'day';
  tasksDone: number;
  habitsChecked: number;
  averageMood: number | null;
}

export interface WeekReport extends ReportBase {
  period: 'week';
  questDeltas: QuestDelta[];
  topWins: string[];
}

export interface MonthReport extends ReportBase {
  period: 'month';
  questsCompleted: QuestRef[];
  seasonProgress: SeasonProgressSnapshot | null;
}

export interface QuarterReport extends ReportBase {
  period: 'quarter';
  seasonsCompleted: SeasonRef[];
  valueAlignment: ValueAlignmentBreakdown;
}

export interface YearReport extends ReportBase {
  period: 'year';
  valueArc: ValueArcData;
  throughLine: ValueTag;
}

export type PeriodReport = DayReport | WeekReport | MonthReport | QuarterReport | YearReport;
