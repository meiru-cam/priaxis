import type { DailyReviewOutput, WeeklyReviewOutput } from './ai/prompts/common';
import type { ReviewVerdict } from '../types/review-draft';
import type { SuccessItem } from '../features/daily/components/DailyJournalFormFields';

/**
 * Shared verdict-classification core. Outcome is decided by whether any of the
 * AI-GENERATED fields changed — user-only fields must never flip an accepted
 * draft to `edit`.
 */
function classifyVerdict(args: {
  traceId?: string | null;
  type: 'daily' | 'weekly';
  aiOutput: DailyReviewOutput | WeeklyReviewOutput;
  userFinal: Record<string, unknown> | null;
  aiFields: string[];
  fieldsChanged?: string[];
  rating?: number | null;
  reject?: boolean;
}): ReviewVerdict {
  const { traceId, type, aiOutput, userFinal, aiFields, fieldsChanged = [], rating = null, reject = false } = args;
  if (reject) {
    return { traceId: traceId ?? null, type, outcome: 'reject', aiDraft: aiOutput, userFinal: null, fieldsChanged, rating };
  }
  const aiFieldChanged = fieldsChanged.some((f) => aiFields.includes(f));
  return {
    traceId: traceId ?? null,
    type,
    outcome: aiFieldChanged ? 'edit' : 'accept',
    aiDraft: aiOutput,
    userFinal,
    fieldsChanged,
    rating,
  };
}

/** Build the verdict body for a DAILY review draft (AI fields: successes, mood). */
export function buildReviewVerdict(args: {
  traceId?: string | null;
  aiOutput: DailyReviewOutput;
  userSuccesses?: SuccessItem[];
  userMood?: string;
  fieldsChanged?: string[];
  rating?: number | null;
  reject?: boolean;
}): ReviewVerdict {
  const { traceId, aiOutput, userSuccesses = [], userMood, fieldsChanged, rating, reject } = args;
  return classifyVerdict({
    traceId,
    type: 'daily',
    aiOutput,
    userFinal: { successes: userSuccesses.map((s) => ({ content: s.content, category: s.category })), mood: userMood },
    aiFields: ['successes', 'mood'],
    fieldsChanged,
    rating,
    reject,
  });
}

/** Build the verdict body for a WEEKLY review draft (AI fields: challenges, nextWeekAdjustments, mood, satisfaction). */
export function buildWeeklyReviewVerdict(args: {
  traceId?: string | null;
  aiOutput: WeeklyReviewOutput;
  userFinal?: Partial<WeeklyReviewOutput>;
  fieldsChanged?: string[];
  reject?: boolean;
}): ReviewVerdict {
  return classifyVerdict({
    traceId: args.traceId,
    type: 'weekly',
    aiOutput: args.aiOutput,
    userFinal: args.userFinal ?? null,
    aiFields: ['challenges', 'nextWeekAdjustments', 'mood', 'satisfaction'],
    fieldsChanged: args.fieldsChanged,
    rating: null,
    reject: args.reject,
  });
}
