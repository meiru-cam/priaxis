import { describe, it, expect } from 'vitest';
import { buildDailyReviewPrompt } from '../lib/ai/prompts/daily-review';
import { buildWeeklyReviewPrompt } from '../lib/ai/prompts/weekly-review';

describe('buildDailyReviewPrompt', () => {
  it('builds a prompt with tasks and habits', () => {
    const prompt = buildDailyReviewPrompt({
      date: '2026-04-16',
      completedTasks: [
        { name: 'Fix login bug', questName: 'Auth System' },
        { name: 'Write tests' },
      ],
      habits: [
        { name: 'Meditate', checkedIn: true },
        { name: 'Exercise', checkedIn: false },
      ],
    });
    expect(prompt).toContain('2026-04-16');
    expect(prompt).toContain('Fix login bug');
    expect(prompt).toContain('Auth System');
    expect(prompt).toContain('Meditate');
    expect(prompt).toContain('"successes"');
    expect(prompt).toContain('"mood"');
    expect(prompt).not.toContain('"energy"');
    expect(prompt).not.toContain('"analyticalReview"');
    expect(prompt).not.toContain('"workPatterns"');
  });

  it('handles empty tasks and habits', () => {
    const prompt = buildDailyReviewPrompt({
      date: '2026-04-16',
      completedTasks: [],
      habits: [],
    });
    expect(prompt).toContain('2026-04-16');
    expect(prompt).toContain('"successes"');
    expect(prompt).toContain('"mood"');
    expect(prompt).not.toContain('"energy"');
  });

  it('includes Chinese language directive when lang=zh', () => {
    const prompt = buildDailyReviewPrompt({
      date: '2026-04-16',
      completedTasks: [],
      habits: [],
      lang: 'zh',
    });
    expect(prompt).toContain('Simplified Chinese');
  });
});

describe('buildWeeklyReviewPrompt', () => {
  it('builds a prompt with weekly data', () => {
    const prompt = buildWeeklyReviewPrompt({
      weekStartDate: '2026-04-13',
      completedTasks: [{ name: 'Task A', questName: 'Quest 1' }],
      missedTasks: [{ name: 'Task B', important: true }],
      habits: [{ name: 'Sleep early', checkedIn: true }],
      activeQuests: [{ name: 'Quest 1', progress: 60 }],
      dailySuccesses: [
        { date: '2026-04-13', successes: ['Fixed the bug'] },
      ],
    });
    expect(prompt).toContain('2026-04-13');
    expect(prompt).toContain('Task A');
    expect(prompt).toContain('Task B');
    expect(prompt).toContain('"challenges"');
    expect(prompt).toContain('"nextWeekAdjustments"');
    expect(prompt).toContain('"satisfaction"');
    expect(prompt).toContain('"mood"');
    expect(prompt).not.toContain('"successJournal"');
    expect(prompt).not.toContain('"weeklyAnalysis"');
  });
});
