import { JSON_INSTRUCTION, type Lang } from './common';

export interface DailyReviewParams {
  date: string;
  completedTasks: { name: string; questName?: string }[];
  habits: { name: string; checkedIn: boolean }[];
  lang?: Lang;
}

const OUTPUT_SCHEMA = `{
  "successes": [
    { "content": "string — one specific accomplishment, referencing the task name", "category": "work|study|health|life|habit" }
  ],
  "mood": "amazing|cool|great|happy|pleased"
}`;

export function buildDailyReviewPrompt(params: DailyReviewParams): string {
  const { date, completedTasks, habits, lang = 'en' } = params;

  const taskLines = completedTasks.length > 0
    ? completedTasks.map(t => `- ${t.name}${t.questName ? ` (${t.questName})` : ''}`).join('\n')
    : '  (none)';

  const habitLines = habits.length > 0
    ? habits.map(h => `- ${h.name}: ${h.checkedIn ? '✓' : '✗'}`).join('\n')
    : '  (none tracked)';

  const langInstruction = lang === 'zh'
    ? 'Write all natural-language fields (success content, etc.) in Simplified Chinese (简体中文). JSON keys and enum values stay in English.'
    : 'Write all natural-language fields in English. JSON keys and enum values stay in English.';

  return `You are generating a brief daily review. Be warm, specific, and terse.

${langInstruction}

## Date
${date}

## Completed Tasks (${completedTasks.length})
${taskLines}

## Habits
${habitLines}

---

List 0–3 successes, each tied to a specific completed task or checked-in habit above. Quality over quantity: if nothing meaningful happened, return an empty array — the user will fill it in themselves. Do not invent or pad with vague positives like "rested" or "took a break" unless that was the actual win. Each success must be one short, specific sentence. Suggest mood based on completion rate and habit adherence.

${JSON_INSTRUCTION}

${OUTPUT_SCHEMA}`;
}
