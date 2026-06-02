import { describe, it, expect } from 'vitest';
import { migrateMotivationToReward } from '../stores/migrate-game-state';
import type { GameData } from '../types/game-data';

function stateWith(partial: Partial<GameData> & { seasonHistory?: any[] }): GameData {
  return {
    customTasks: [],
    mainQuests: [],
    activeSeasons: [],
    archivedTasks: [],
    ...partial,
  } as GameData;
}

describe('migrateMotivationToReward', () => {
  it('moves parseable task motivation to reward field', () => {
    const state = stateWith({
      customTasks: [
        {
          id: 't1', name: 'task', status: 'todo', important: false, effort: 'medium',
          taskType: 'tax', createdAt: '2026-04-12T00:00:00Z', completed: false,
          motivation: 'drink 1 coffee',
        } as any,
      ],
    });
    const result = migrateMotivationToReward(state);
    expect(result.customTasks[0].reward).toBe('drink 1 coffee');
    expect(result.customTasks[0].motivation).toBeUndefined();
  });

  it('leaves prose motivation in place', () => {
    const state = stateWith({
      customTasks: [
        {
          id: 't2', name: 'task', status: 'todo', important: false, effort: 'medium',
          taskType: 'tax', createdAt: '2026-04-12T00:00:00Z', completed: false,
          motivation: 'Because finishing this unlocks graduation and I owe it to past-me',
        } as any,
      ],
    });
    const result = migrateMotivationToReward(state);
    expect(result.customTasks[0].motivation).toBe('Because finishing this unlocks graduation and I owe it to past-me');
    expect(result.customTasks[0].reward).toBeUndefined();
  });

  it('migrates quest motivation to reward', () => {
    const state = stateWith({
      mainQuests: [
        { id: 'q1', title: 'q', status: 'active', progress: 0, important: false,
          createdAt: '2026-04-12T00:00:00Z', motivation: 'buy 1 climbing shoes' } as any,
      ],
    });
    const result = migrateMotivationToReward(state);
    expect(result.mainQuests[0].reward).toBe('buy 1 climbing shoes');
    expect(result.mainQuests[0].motivation).toBeUndefined();
  });

  it('migrates chapter motivation inside activeSeasons', () => {
    const state = stateWith({
      activeSeasons: [
        {
          id: 's1', name: 'season', category: 'explore', startDate: '2026-04-01',
          status: 'active', level: 1, experience: 0, createdAt: '2026-04-01T00:00:00Z',
          chapters: [
            { id: 'c1', title: 'ch', order: 1, progress: 0, status: 'active', motivation: 'rest 1 spa session' } as any,
          ],
        } as any,
      ],
    });
    const result = migrateMotivationToReward(state);
    expect(result.activeSeasons[0].chapters[0].reward).toBe('rest 1 spa session');
    expect(result.activeSeasons[0].chapters[0].motivation).toBeUndefined();
  });

  it('migrates season-level motivation', () => {
    const state = stateWith({
      activeSeasons: [
        {
          id: 's2', name: 'season', category: 'career', startDate: '2026-04-01',
          status: 'active', level: 1, experience: 0, createdAt: '2026-04-01T00:00:00Z',
          chapters: [],
          motivation: 'eat 1 nice dinner',
        } as any,
      ],
    });
    const result = migrateMotivationToReward(state);
    expect(result.activeSeasons[0].reward).toBe('eat 1 nice dinner');
    expect(result.activeSeasons[0].motivation).toBeUndefined();
  });

  it('is idempotent — running twice produces same result', () => {
    const state = stateWith({
      customTasks: [
        { id: 't', name: 'task', status: 'todo', important: false, effort: 'medium',
          taskType: 'tax', createdAt: '2026-04-12T00:00:00Z', completed: false,
          motivation: 'drink 1 coffee' } as any,
      ],
    });
    const once = migrateMotivationToReward(state);
    const twice = migrateMotivationToReward(once);
    expect(twice.customTasks[0].reward).toBe('drink 1 coffee');
    expect(twice.customTasks[0].motivation).toBeUndefined();
  });

  it('migrates seasonHistory season and chapter motivation', () => {
    const state = stateWith({
      seasonHistory: [
        {
          id: 's3', name: 'completed season', category: 'connect', startDate: '2025-01-01',
          status: 'completed', level: 1, experience: 0, createdAt: '2025-01-01T00:00:00Z',
          chapters: [
            { id: 'c1', title: 'ch', order: 1, progress: 100, status: 'completed', motivation: 'drink 1 coffee' } as any,
          ],
          motivation: 'eat 1 hotpot',
        } as any,
      ],
    } as any);
    const result = migrateMotivationToReward(state);
    expect(result.seasonHistory[0].reward).toBe('eat 1 hotpot');
    expect(result.seasonHistory[0].motivation).toBeUndefined();
    expect(result.seasonHistory[0].chapters[0].reward).toBe('drink 1 coffee');
    expect(result.seasonHistory[0].chapters[0].motivation).toBeUndefined();
  });

  it('does not touch entities that already have both fields set', () => {
    const state = stateWith({
      customTasks: [
        { id: 't', name: 'task', status: 'todo', important: false, effort: 'medium',
          taskType: 'tax', createdAt: '2026-04-12T00:00:00Z', completed: false,
          motivation: 'Because it matters',
          reward: 'drink 1 coffee' } as any,
      ],
    });
    const result = migrateMotivationToReward(state);
    expect(result.customTasks[0].motivation).toBe('Because it matters');
    expect(result.customTasks[0].reward).toBe('drink 1 coffee');
  });
});
