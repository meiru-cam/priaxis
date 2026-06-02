import { describe, it, expect } from 'vitest';
import { reshapeImportedData } from '../services/data-export';

describe('reshapeImportedData', () => {
  it('passes through an already-nested (v24) blob', () => {
    const nested = { entities: { tasks: [{ id: 't1' }], quests: [], seasons: [], categories: [] } };
    const { data, recognized } = reshapeImportedData(nested);
    expect(recognized).toBe(true);
    expect(data).toBe(nested);
  });

  it('reshapes a legacy flat backup into nested AppState (no data loss)', () => {
    const flat = {
      customTasks: [{ id: 't1', name: 'Restore me', status: 'todo', effort: 'quick', taskType: 'creative' }],
      mainQuests: [{ id: 'q1', title: 'Old quest', status: 'active' }],
      activeSeasons: [{ id: 's1', name: 'Old season', status: 'active', category: 'career' }],
      version: 22,
    };
    const { data, recognized } = reshapeImportedData(flat);
    expect(recognized).toBe(true);
    expect(data.entities?.tasks?.[0]?.name).toBe('Restore me');
    expect(data.entities?.quests?.[0]?.title).toBe('Old quest');
    expect(data.entities?.seasons?.[0]?.name).toBe('Old season');
  });

  it('rejects an unrecognized blob (neither nested nor legacy)', () => {
    const { recognized } = reshapeImportedData({ foo: 1, bar: 'baz' });
    expect(recognized).toBe(false);
  });

  it('rejects non-object input', () => {
    expect(reshapeImportedData(null).recognized).toBe(false);
    expect(reshapeImportedData('nope').recognized).toBe(false);
  });
});
