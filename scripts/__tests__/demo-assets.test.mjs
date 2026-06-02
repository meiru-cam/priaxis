import { describe, expect, it } from 'vitest';
import {
  assertDemoDataIsPublicOnly,
  buildDemoForecastBoard,
  buildDemoGameState,
  buildDemoStores,
} from '../demo/demo-data.mjs';

describe('release demo data', () => {
  it('builds sanitized persisted stores for a fresh browser context', () => {
    const stores = buildDemoStores();

    expect(Object.keys(stores).sort()).toEqual([
      'priaxis:game',
      'priaxis:journal',
      'priaxis:pomodoro',
      'priaxis:ui',
    ]);

    const game = JSON.parse(stores['priaxis:game']);
    expect(game.version).toBe(24);
    expect(game.state.entities.seasons[0].name).toBe('Build a Research Practice');
    expect(game.state.entities.quests[0].title).toBe('Publish a Small Field Note');
    expect(game.state.entities.tasks.map((t) => t.name)).toContain('Draft 900 words');
  });

  it('uses public-facing neutral demo content only', () => {
    expect(() => assertDemoDataIsPublicOnly()).not.toThrow();

    const serialized = JSON.stringify({
      game: buildDemoGameState(),
      forecast: buildDemoForecastBoard(),
    });
    expect(serialized).not.toMatch(/zhangmeiru|Downloads\/earth-online-game|private\/tmp|LLMs-from-scratch/i);
    expect(serialized).toContain('Earth Online');
    expect(serialized).toContain('Small loops compound');
  });

  it('ships forecast data through the demo fixture instead of local runs files', () => {
    const board = buildDemoForecastBoard();

    expect(board.forecasts).toHaveLength(3);
    expect(board.forecasts[0].question).toMatch(/focused research sessions/i);
    expect(board.forecasts[0].linkedEntities.map((e) => e.name)).toContain('Publish a Small Field Note');
  });
});
