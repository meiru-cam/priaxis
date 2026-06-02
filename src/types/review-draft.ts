// src/types/review-draft.ts
import type { DailySuccessEntry, WeeklyReview } from './journal';
import type { DailyReviewOutput, WeeklyReviewOutput } from '../lib/ai/prompts/common';

/** Status of an AI-generated review draft */
export type DraftStatus = 'pending' | 'reviewed' | 'saved';

/** Data snapshot sent to Claude for analysis (daily) */
export interface DailyReviewDraftInput {
  date: string;
  type: 'daily';
  tasks: {
    completed: Array<{ name: string; completedAt: string; questName?: string }>;
  };
  habits: Array<{ name: string; checkedIn: boolean }>;
}

/** Data snapshot sent to Claude for analysis (weekly) */
export interface WeeklyReviewDraftInput {
  date: string;
  type: 'weekly';
  tasks: {
    completed: Array<{ name: string; completedAt: string; questName?: string }>;
    missed: Array<{ name: string; deadline?: string; importance?: string; questName?: string }>;
  };
  habits: Array<{ name: string; checkedIn: boolean }>;
  activeQuests: Array<{ name: string; progress: number; importance?: string }>;
  dailySuccesses: Array<{ date: string; successes: string[] }>;
}

export type ReviewDraftInput = DailyReviewDraftInput | WeeklyReviewDraftInput;

/** Fields added to journal entries when they originate as AI drafts */
export interface DraftMetadata {
  isDraft: boolean;
  aiGenerated: boolean;
  draftStatus: DraftStatus;
  /**
   * Natural key the bridge stamps on every stored draft: the day (daily) or the
   * week-start (weekly) `YYYY-MM-DD`. Weekly drafts do NOT carry `weekStartDate`,
   * so this `date` is the only reliable per-draft key.
   */
  date: string;
  rawInput: ReviewDraftInput;
  aiOutput: DailyReviewOutput | WeeklyReviewOutput;
  /** Join key into runs/llm-calls (stamped by the bridge on the agent-pushed draft). */
  traceId?: string | null;
}

/**
 * A daily review draft. `type: 'daily'` is the discriminant of the
 * `DailyReviewDraft | WeeklyReviewDraft` union — narrowing on `draft.type`
 * picks the correct arm.
 */
export type DailyReviewDraft = DailySuccessEntry & DraftMetadata & { type: 'daily' };

/** A weekly review draft (discriminated by `type: 'weekly'`). */
export type WeeklyReviewDraft = WeeklyReview & DraftMetadata & { type: 'weekly' };

export type VerdictOutcome = 'accept' | 'edit' | 'reject';

/** Body POSTed to the bridge `/api/game/verdicts` route. */
export interface ReviewVerdict {
  traceId: string | null;
  type: 'daily' | 'weekly';
  outcome: VerdictOutcome;
  aiDraft: DailyReviewOutput | WeeklyReviewOutput;
  userFinal: Record<string, unknown> | null;
  fieldsChanged: string[];
  rating: number | null;
}
