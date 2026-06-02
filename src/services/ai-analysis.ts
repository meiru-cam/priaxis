/**
 * AI Analysis Service — completion reviews for all entity levels.
 * Uses centralized prompt builders from src/lib/ai/prompts/.
 */

import { CLAUDE_MODEL, proxyClaudeQuery } from '../lib/ai/provider-proxy';
import { parseAIJson } from '../lib/ai/parse-json';
import { buildCompletionReviewPrompt } from '../lib/ai/prompts/completion-review';
import type { CompletionReviewOutput, Lang, ReviewLevel } from '../lib/ai/prompts/common';

export type { CompletionReviewOutput } from '../lib/ai/prompts/common';

export interface AnalyzeCompletionInput {
  level: ReviewLevel;
  entityName: string;
  entityDescription?: string;
  userReview: string;
  satisfaction: number;
  language?: Lang;
  childSummary?: string;
  linkedGoals?: string;
}

export interface AnalyzeCompletionResult {
  success: boolean;
  analysis?: CompletionReviewOutput;
  error?: string;
}

/**
 * Analyze a completed entity (task, quest, chapter, or season).
 * Returns structured review with affirmation, attribute gains, skill progress,
 * summary, insights, and growth suggestions.
 */
export async function analyzeCompletion(
  input: AnalyzeCompletionInput
): Promise<AnalyzeCompletionResult> {
  const lang = input.language || 'en';

  try {
    const prompt = buildCompletionReviewPrompt({
      level: input.level,
      entityName: input.entityName,
      entityDescription: input.entityDescription,
      userReview: input.userReview,
      satisfaction: input.satisfaction,
      language: lang,
      childSummary: input.childSummary,
      linkedGoals: input.linkedGoals,
    });

    const response = await proxyClaudeQuery({
      messages: [{ role: 'user', content: prompt }],
      model: CLAUDE_MODEL,
      tools: false,
      maxTurns: 1,
    });

    const analysis = parseAIJson<CompletionReviewOutput>(response.text ?? '');

    if (analysis && typeof analysis.affirmation === 'string' && analysis.affirmation.length > 0) {
      return {
        success: true,
        analysis: {
          affirmation: analysis.affirmation,
          attributeGains: Array.isArray(analysis.attributeGains) ? analysis.attributeGains : [],
          skillProgress: Array.isArray(analysis.skillProgress) ? analysis.skillProgress : [],
          summary: String(analysis.summary || ''),
          insights: Array.isArray(analysis.insights) ? analysis.insights : [],
          growthSuggestions: Array.isArray(analysis.growthSuggestions) ? analysis.growthSuggestions : [],
        },
      };
    }

    throw new Error('Invalid analysis structure');
  } catch (error) {
    console.error('[AI Analysis] Failed:', error);
    return generateLocalAnalysis(input);
  }
}

// Legacy alias — existing TaskReviewModal imports this name
export async function analyzeTaskCompletion(input: {
  taskName: string;
  taskDescription?: string;
  review: string;
  satisfaction?: number;
  language?: Lang;
  // Legacy fields accepted but ignored
  actualTime?: number;
  actualEnergy?: number;
  taskType?: string;
  analysisMode?: string;
  beliefSystem?: unknown;
  linkedTo?: string;
}): Promise<{ success: boolean; analysis?: CompletionReviewOutput; error?: string }> {
  return analyzeCompletion({
    level: 'task',
    entityName: input.taskName,
    entityDescription: input.taskDescription,
    userReview: input.review,
    satisfaction: input.satisfaction ?? 3,
    language: input.language,
  });
}

/**
 * Local fallback when AI is unavailable.
 */
function generateLocalAnalysis(input: AnalyzeCompletionInput): AnalyzeCompletionResult {
  const isZh = (input.language || 'en') === 'zh';
  const name = input.entityName;

  const summaries = isZh
    ? [`完成了「${name}」，继续保持！`, `「${name}」已完成，每一步都是进步。`]
    : [`Completed "${name}", keep up the momentum!`, `"${name}" done. Every step counts.`];

  const affirmations = isZh
    ? ['每一个完成，都是通往伟大的一步。', '坚持是一种力量，完成是一种奖励。', '你正在成为更好的自己。']
    : ['Every finish is a step towards greatness.', 'Persistence is power, completion is the reward.', 'You are becoming a better version of yourself.'];

  return {
    success: true,
    analysis: {
      summary: summaries[Math.floor(Math.random() * summaries.length)],
      affirmation: affirmations[Math.floor(Math.random() * affirmations.length)],
      attributeGains: [{ attribute: isZh ? '行动力' : 'Action', reason: isZh ? '完成了一个目标' : 'Completed a goal' }],
      skillProgress: [],
      insights: [],
      growthSuggestions: input.satisfaction !== undefined && input.satisfaction <= 2
        ? [isZh ? '下次可以尝试拆分成更小的步骤' : 'Try breaking into smaller steps next time']
        : [],
    },
  };
}

export function isAIAvailable(): boolean {
  return true;
}
