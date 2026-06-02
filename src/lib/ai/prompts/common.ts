import type { Mood } from '../../../types/mood';

export type Lang = 'zh' | 'en';

export type ReviewLevel = 'task' | 'quest' | 'chapter' | 'season';

export const TONE_EN = 'You are a warm, specific, professional personal growth coach. Ground your analysis in the actual data provided. No generic platitudes.';
export const TONE_ZH = '你是一个温暖、专业的个人成长教练。基于实际数据进行分析，不说空泛的鼓励话。';

export const JSON_INSTRUCTION = 'IMPORTANT: Return ONLY a valid JSON object. No prose, no markdown fences, no explanation.';

export const ATTRIBUTES_EN = ['Vitality', 'Truth', 'Insight', 'Imagination', 'Action', 'Charm'] as const;
export const ATTRIBUTES_ZH = ['生命力', '求真力', '洞察力', '想象力', '行动力', '魅力'] as const;

export interface CompletionReviewOutput {
  affirmation: string;
  attributeGains: { attribute: string; reason: string }[];
  skillProgress: { skill: string; reason: string }[];
  summary: string;
  insights: string[];
  growthSuggestions: string[];
}

export interface DailyReviewOutput {
  successes: { content: string; category: string }[];
  mood: Mood;
}

export interface WeeklyReviewOutput {
  challenges: string;
  nextWeekAdjustments: string;
  mood: Mood;
  satisfaction: 1 | 2 | 3 | 4 | 5;
}
