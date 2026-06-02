import { describe, it, expect } from 'vitest';
import { buildCompletionReviewPrompt } from '../lib/ai/prompts/completion-review';

describe('buildCompletionReviewPrompt', () => {
  const baseParams = {
    entityName: 'Fix login bug',
    userReview: 'It was challenging but I learned a lot about auth flows',
    satisfaction: 4,
    language: 'en' as const,
  };

  it('builds a task-level prompt', () => {
    const prompt = buildCompletionReviewPrompt({ ...baseParams, level: 'task' });
    expect(prompt).toContain('Fix login bug');
    expect(prompt).toContain('auth flows');
    expect(prompt).toContain('concise');
    expect(prompt).toContain('JSON');
  });

  it('builds a quest-level prompt with child summary', () => {
    const prompt = buildCompletionReviewPrompt({
      ...baseParams,
      level: 'quest',
      childSummary: 'Tasks completed: Fix login bug, Add tests, Update docs',
    });
    expect(prompt).toContain('quest');
    expect(prompt).toContain('Tasks completed');
    expect(prompt).toContain('patterns');
  });

  it('builds a season-level prompt with linked goals', () => {
    const prompt = buildCompletionReviewPrompt({
      ...baseParams,
      level: 'season',
      childSummary: 'Chapters: Auth System, Payment Flow, Launch Prep',
      linkedGoals: 'Career goal: Ship production app by Q3',
    });
    expect(prompt).toContain('season');
    expect(prompt).toContain('reflective');
    expect(prompt).toContain('values');
    expect(prompt).toContain('Career goal');
  });

  it('builds Chinese prompt when language is zh', () => {
    const prompt = buildCompletionReviewPrompt({
      ...baseParams,
      language: 'zh',
      level: 'task',
    });
    expect(prompt).toContain('中文');
  });

  it('includes entity description when provided', () => {
    const prompt = buildCompletionReviewPrompt({
      ...baseParams,
      level: 'task',
      entityDescription: 'OAuth2 session handling fix',
    });
    expect(prompt).toContain('OAuth2 session handling fix');
  });

  it('builds a chapter-level prompt with developmental depth', () => {
    const prompt = buildCompletionReviewPrompt({
      ...baseParams,
      level: 'chapter',
      childSummary: 'Quests: Auth System, Payment Flow',
    });
    expect(prompt).toContain('chapter');
    expect(prompt).toContain('developmental');
    expect(prompt).toContain('patterns');
    expect(prompt).not.toContain('values');
  });

  it('handles empty userReview gracefully', () => {
    const prompt = buildCompletionReviewPrompt({
      ...baseParams,
      userReview: '',
      level: 'task',
    });
    expect(prompt).toContain('(None)');
  });

  it('includes the output schema', () => {
    const prompt = buildCompletionReviewPrompt({ ...baseParams, level: 'task' });
    expect(prompt).toContain('"affirmation"');
    expect(prompt).toContain('"summary"');
    expect(prompt).toContain('"insights"');
    expect(prompt).toContain('"growthSuggestions"');
  });
});
