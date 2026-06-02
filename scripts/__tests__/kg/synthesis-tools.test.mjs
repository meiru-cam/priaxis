import { describe, it, expect, afterAll } from 'vitest';
import { makeToolHandlers, TOOL_SCHEMAS } from '../../kg/synthesis-tools.js';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const existingPatterns = [
  { id: 'p1', type: 'pattern', label: 'Drops habits in deadline weeks', status: 'confirmed' },
  { id: 'p2', type: 'pattern', label: 'Old idea', status: 'rejected' },
  { id: 'n1', type: 'value', label: 'not a pattern', status: 'confirmed' },
];

describe('synthesis tools', () => {
  it('TOOL_SCHEMAS lists the 4 tools', () => {
    expect(TOOL_SCHEMAS.map(t => t.function.name).sort()).toEqual(
      ['get_quests_seasons_habits', 'list_existing_patterns', 'list_recent_cases', 'search_events']
    );
  });

  it('search_events schema has required sinceWeeks and type as optional property', () => {
    const schema = TOOL_SCHEMAS.find(t => t.function.name === 'search_events');
    expect(schema).toBeDefined();
    const params = schema.function.parameters;
    // sinceWeeks must be required
    expect(params.required).toContain('sinceWeeks');
    // type must exist as a property but NOT be required
    expect(params.properties).toHaveProperty('type');
    expect(params.required).not.toContain('type');
  });

  it('list_existing_patterns returns only pattern nodes with label+status', async () => {
    const h = makeToolHandlers({ root: '/tmp/none', gameState: {}, existingPatterns });
    const res = await h.list_existing_patterns({});
    expect(res).toEqual([
      { label: 'Drops habits in deadline weeks', status: 'confirmed' },
      { label: 'Old idea', status: 'rejected' },
    ]);
  });
});

// Shared temp root for all fixture-based tests
const tempRoot = join(tmpdir(), `kg-synthesis-test-${Date.now()}`);

afterAll(() => {
  try { rmSync(tempRoot, { recursive: true, force: true }); } catch {}
});

// Fixture test for search_events
describe('search_events fixture', () => {
  it('counts task.completed events by ISO week', async () => {
    // Anchor both events to mid-week (Wednesday noon) of last week so they are
    // always inside sinceWeeks=4 AND always in the same ISO week — relative
    // offsets like "now - 3 days" can straddle the Mon-start week boundary
    // depending on the calendar day the test runs.
    const wed = new Date();
    wed.setUTCHours(12, 0, 0, 0);
    const dow = (wed.getUTCDay() + 6) % 7; // 0 = Monday
    wed.setUTCDate(wed.getUTCDate() - dow - 7 + 2); // Monday this week → Wednesday last week
    const recentTs1 = wed.toISOString();
    const recentTs2 = new Date(wed.getTime() + 4 * 3600 * 1000).toISOString();

    const eventsDir = join(tempRoot, 'runs', 'events');
    mkdirSync(eventsDir, { recursive: true });

    const eventsFile = join(eventsDir, 'recent.jsonl');
    writeFileSync(eventsFile, [
      JSON.stringify({ ts: recentTs1, type: 'task.completed' }),
      JSON.stringify({ ts: recentTs2, type: 'task.completed' }),
    ].join('\n') + '\n');

    const h = makeToolHandlers({ root: tempRoot, gameState: {}, existingPatterns: [] });
    const result = await h.search_events({ type: 'task.completed', sinceWeeks: 4 });

    expect(result.total).toBe(2);
    // Exactly one ISO-week bucket (both events are 3 days ago, same week)
    expect(Object.keys(result.byWeek).length).toBe(1);
    // That bucket sums to 2
    expect(Object.values(result.byWeek).reduce((a, b) => a + b, 0)).toBe(2);
  });
});

// Fixture test for list_recent_cases
describe('list_recent_cases fixture', () => {
  it('returns only in-window cases mapped to the correct fields', async () => {
    const casesDir = join(tempRoot, 'runs', 'cases');
    mkdirSync(casesDir, { recursive: true });

    const recentTs = new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString();
    const oldTs = new Date(Date.now() - 60 * 24 * 3600 * 1000).toISOString();

    const inWindow = {
      id: 'case-001',
      kind: 'weekly_episode',
      date: recentTs.slice(0, 10),
      ts: recentTs,
      situationText: 'Had a deadline and skipped gym',
      decisionText: 'Chose sleep over workout',
      outcomeText: 'Felt better the next day',
    };
    const outOfWindow = {
      id: 'case-old',
      kind: 'weekly_episode',
      date: oldTs.slice(0, 10),
      ts: oldTs,
      situationText: 'Old situation',
      decisionText: 'Old decision',
      outcomeText: 'Old outcome',
    };

    writeFileSync(
      join(casesDir, 'index.jsonl'),
      [JSON.stringify(inWindow), JSON.stringify(outOfWindow)].join('\n') + '\n'
    );

    const h = makeToolHandlers({ root: tempRoot, gameState: {}, existingPatterns: [] });
    // weeks: 8 — the recent case is 5 days ago (in window), old is 60 days ago (out)
    const result = await h.list_recent_cases({ weeks: 8 });

    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({
      id: 'case-001',
      kind: 'weekly_episode',
      date: inWindow.date,
      situation: 'Had a deadline and skipped gym',
      decision: 'Chose sleep over workout',
      outcome: 'Felt better the next day',
    });
  });
});

// Tests for get_quests_seasons_habits
describe('get_quests_seasons_habits', () => {
  it('returns only active seasons and quests, and habit completion adherence', async () => {
    // Two completion-days last week (Wed + Thu), one well outside the window.
    const recent = new Date();
    recent.setUTCHours(12, 0, 0, 0);
    const dow = (recent.getUTCDay() + 6) % 7;
    recent.setUTCDate(recent.getUTCDate() - dow - 7 + 2); // Wednesday last week
    const d1 = recent.toISOString().slice(0, 10);
    const d2 = new Date(recent.getTime() + 24 * 3600 * 1000).toISOString().slice(0, 10);
    const old = new Date(Date.now() - 200 * 24 * 3600 * 1000).toISOString().slice(0, 10);

    const gameState = {
      entities: {
        seasons: [
          { name: 'Career Sprint', category: 'career', status: 'active' },
          { name: 'Old Season', category: 'health', status: 'completed' },
        ],
        quests: [
          { title: 'Ship KG synthesis', status: 'active', progress: 0.4 },
          { title: 'Archived quest', status: 'completed', progress: 1.0 },
        ],
      },
      recurring: {
        habits: [
          { name: 'Morning run', frequencyType: 'daily', active: true,
            completionHistory: { [d1]: { count: 1 }, [d2]: { count: 1 }, [old]: { count: 1 } } },
          { name: 'Evening journal', frequencyType: 'daily', active: true, completionHistory: {} },
        ],
      },
    };

    const h = makeToolHandlers({ root: tempRoot, gameState, existingPatterns: [], weeks: 8 });
    const result = await h.get_quests_seasons_habits();

    expect(result.windowWeeks).toBe(8);
    expect(result.seasons).toEqual([{ name: 'Career Sprint', category: 'career' }]);
    expect(result.quests).toEqual([{ title: 'Ship KG synthesis', progress: 0.4 }]);

    // Habit with two in-window completions (old one excluded) reports adherence
    const run = result.habits.find((x) => x.name === 'Morning run');
    expect(run.completionDaysInWindow).toBe(2);
    expect(run.lastCompleted).toBe(d2);
    expect(Object.values(run.byWeek).reduce((a, b) => a + b, 0)).toBe(2);

    // Habit with no completions reports zero — the only valid basis for a "missed" claim
    const journal = result.habits.find((x) => x.name === 'Evening journal');
    expect(journal.completionDaysInWindow).toBe(0);
    expect(journal.lastCompleted).toBeNull();
  });
});
