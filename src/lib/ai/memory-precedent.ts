// src/lib/ai/memory-precedent.ts
// Pure helpers for injecting case-bank precedent into the weekly review prompt.

export interface PrecedentCase {
  situationText: string;
  decisionText?: string;
  outcomeText?: string;
  date?: string;
}

interface WeeklyInputLike {
  completedTasks?: Array<{ name: string }>;
  activeQuests?: Array<{ name: string; progress?: number }>;
}

export function buildWeeklySituationQuery(input: WeeklyInputLike): string {
  const tasks = (input.completedTasks ?? []).map((t) => t.name).join(', ');
  const quests = (input.activeQuests ?? []).map((q) => q.name).join(', ');
  return [
    tasks ? `Completed this week: ${tasks}` : '',
    quests ? `Active quests: ${quests}` : '',
  ].filter(Boolean).join('. ');
}

export function formatPrecedentBlock(cases: PrecedentCase[] | undefined): string {
  if (!cases || cases.length === 0) return '';
  const lines = cases.map((c, i) => {
    const parts = [`${i + 1}. ${c.situationText}`];
    if (c.outcomeText) parts.push(`   Outcome: ${c.outcomeText}`);
    if (c.decisionText) parts.push(`   Decision: ${c.decisionText}`);
    return parts.join('\n');
  });
  return `\n\n## Past precedent (similar past weeks — for grounding, do not quote verbatim)\n${lines.join('\n')}`;
}
