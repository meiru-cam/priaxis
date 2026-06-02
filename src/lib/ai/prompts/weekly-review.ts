import { JSON_INSTRUCTION, type Lang } from './common';

export interface WeeklyReviewParams {
  weekStartDate: string;
  completedTasks: { name: string; questName?: string }[];
  missedTasks: { name: string; important?: boolean }[];
  habits: { name: string; checkedIn: boolean }[];
  activeQuests: { name: string; progress: number }[];
  dailySuccesses: { date: string; successes: string[] }[];
  lang?: Lang;
}

const OUTPUT_SCHEMA = `{
  "challenges": "string — what was hard this week, be specific about which tasks or areas",
  "nextWeekAdjustments": "string — 1-3 concrete changes to make next week",
  "mood": "amazing|cool|great|happy|pleased",
  "satisfaction": 1-5
}`;

export function buildWeeklyReviewPrompt(params: WeeklyReviewParams): string {
  const { weekStartDate, completedTasks, missedTasks, habits, activeQuests, dailySuccesses, lang = 'en' } = params;
  const langInstruction = lang === 'zh'
    ? 'Write all natural-language fields (challenges, nextWeekAdjustments, etc.) in Simplified Chinese (简体中文). JSON keys and enum values stay in English.'
    : 'Write all natural-language fields in English. JSON keys and enum values stay in English.';

  const completedLines = completedTasks.length > 0
    ? completedTasks.map(t => `- ${t.name}${t.questName ? ` (${t.questName})` : ''}`).join('\n')
    : '  (none)';

  const missedLines = missedTasks.length > 0
    ? missedTasks.map(t => `- ${t.name}${t.important ? ' [important]' : ''}`).join('\n')
    : '  (none)';

  const habitLines = habits.length > 0
    ? habits.map(h => `- ${h.name}: ${h.checkedIn ? '✓' : '✗'}`).join('\n')
    : '  (none tracked)';

  const questLines = activeQuests.length > 0
    ? activeQuests.map(q => `- ${q.name} (${q.progress}%)`).join('\n')
    : '  (none)';

  const dailyLines = dailySuccesses.length > 0
    ? dailySuccesses.map(d =>
        `### ${d.date}\n${d.successes.map(s => `- ${s}`).join('\n') || '  (no successes)'}`
      ).join('\n\n')
    : '  (no daily data)';

  return `You are generating a weekly review. Be concise and actionable. Focus on challenges and what to adjust — the user will edit this.

${langInstruction}

## Week of ${weekStartDate}

## Completed (${completedTasks.length})
${completedLines}

## Missed / Overdue (${missedTasks.length})
${missedLines}

## Habits
${habitLines}

## Active Quests
${questLines}

## Daily Highlights
${dailyLines}

---

Identify the biggest challenges and suggest concrete adjustments. Be specific — reference task names and quest names. Keep each field under 100 words.

${JSON_INSTRUCTION}

${OUTPUT_SCHEMA}`;
}
