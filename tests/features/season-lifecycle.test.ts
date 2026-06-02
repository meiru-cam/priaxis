// SKIPPED 2026-04-25 — reality-model pivot froze the game-metaphor write paths
// (XP, skill XP, world variables, orchestration, epoch). Phase 2.11 of
// docs/superpowers/plans/2026-04-25-reality-model-pivot.md will delete
// these tests when the pivot lands.

import { describe, it, expect, beforeEach } from 'vitest';
import { createTestGameStore } from '../../src/__tests__/helpers/create-test-store';
import type { TestGameStore } from '../../src/__tests__/helpers/create-test-store';

// ---------------------------------------------------------------------------
// Season creation
// ---------------------------------------------------------------------------

describe('Season creation', () => {
  let testStore: TestGameStore;

  beforeEach(() => {
    testStore = createTestGameStore({ persist: false });
  });

  it('addSeason stores all SMART fields and auto-generates an id', () => {
    const { store } = testStore;

    const seasonId = store.getState().addSeason({
      name: 'Q1 Sprint',
      category: 'work',
      description: 'First quarter focus',
      context: 'Currently in early-stage startup phase',
      motivation: 'Ship MVP and get first users',
      attainable: 'Team of 3, 90 days',
      status: 'active',
      level: 1,
      experience: 0,
      chapters: [],
      startDate: '2026-04-01',
      endDate: '2026-06-30',
      important: true,
    });

    expect(typeof seasonId).toBe('string');
    expect(seasonId.length).toBeGreaterThan(0);
    expect(seasonId).toMatch(/^season/);

    const seasons = store.getState().entities.seasons;
    expect(seasons).toHaveLength(1);

    const season = seasons[0];
    expect(season.id).toBe(seasonId);
    expect(season.name).toBe('Q1 Sprint');
    expect(season.category).toBe('work');
    expect(season.description).toBe('First quarter focus');
    expect(season.context).toBe('Currently in early-stage startup phase');
    expect(season.motivation).toBe('Ship MVP and get first users');
    expect(season.attainable).toBe('Team of 3, 90 days');
    expect(season.important).toBe(true);
    expect(season.startDate).toBe('2026-04-01');
    expect(season.endDate).toBe('2026-06-30');
    expect(season.createdAt).toBeDefined();
  });

  it('addSeason creates a season.created event', () => {
    const { store } = testStore;

    store.getState().addSeason({
      name: 'Event Test Season',
      category: 'study',
      status: 'active',
      level: 1,
      experience: 0,
      chapters: [],
      startDate: '2026-04-01',
    });

    const events = store.getState().execution.events;
    const createdEvent = events.find((e) => e.type === 'season.created');
    expect(createdEvent).toBeDefined();
    expect(createdEvent?.entity.type).toBe('season');
    expect(createdEvent?.entity.name).toBe('Event Test Season');
  });

  it('addSeason prepends new season to the front of activeSeasons', () => {
    const { store } = testStore;

    store.getState().addSeason({
      name: 'First Season',
      category: 'work',
      status: 'active',
      level: 1,
      experience: 0,
      chapters: [],
      startDate: '2026-01-01',
    });

    store.getState().addSeason({
      name: 'Second Season',
      category: 'study',
      status: 'active',
      level: 1,
      experience: 0,
      chapters: [],
      startDate: '2026-04-01',
    });

    const seasons = store.getState().entities.seasons;
    expect(seasons[0].name).toBe('Second Season');
    expect(seasons[1].name).toBe('First Season');
  });
});

// ---------------------------------------------------------------------------
// Chapter added to season
// ---------------------------------------------------------------------------

describe('Chapter added to season', () => {
  let testStore: TestGameStore;

  beforeEach(() => {
    testStore = createTestGameStore({ persist: false });
  });

  it('updateSeason stores chapters with order and linkedQuests', () => {
    const { store } = testStore;

    const seasonId = store.getState().addSeason({
      name: 'Season With Chapters',
      category: 'work',
      status: 'active',
      level: 1,
      experience: 0,
      chapters: [],
      startDate: '2026-04-01',
    });

    const chapter1 = {
      id: 'ch-001',
      title: 'Foundation',
      order: 1,
      progress: 0,
      status: 'active' as const,
      linkedQuests: ['mq-001', 'mq-002'],
    };

    const chapter2 = {
      id: 'ch-002',
      title: 'Build Phase',
      order: 2,
      progress: 0,
      status: 'active' as const,
      linkedQuests: [],
    };

    store.getState().updateSeason(seasonId, { chapters: [chapter1, chapter2] });

    const season = store.getState().entities.seasons.find((s) => s.id === seasonId);
    expect(season?.chapters).toHaveLength(2);

    const ch1 = season?.chapters.find((c) => c.id === 'ch-001');
    expect(ch1?.title).toBe('Foundation');
    expect(ch1?.order).toBe(1);
    expect(ch1?.linkedQuests).toEqual(['mq-001', 'mq-002']);

    const ch2 = season?.chapters.find((c) => c.id === 'ch-002');
    expect(ch2?.order).toBe(2);
    expect(ch2?.linkedQuests).toEqual([]);
  });

  it('updateSeason preserves other season fields when adding chapters', () => {
    const { store } = testStore;

    const seasonId = store.getState().addSeason({
      name: 'Preserved Fields Season',
      category: 'health',
      description: 'Stay consistent',
      status: 'active',
      level: 1,
      experience: 0,
      chapters: [],
      startDate: '2026-04-01',
    });

    store.getState().updateSeason(seasonId, {
      chapters: [{ id: 'ch-x', title: 'Chapter X', order: 1, progress: 0, status: 'active' }],
    });

    const season = store.getState().entities.seasons.find((s) => s.id === seasonId);
    expect(season?.name).toBe('Preserved Fields Season');
    expect(season?.description).toBe('Stay consistent');
    expect(season?.category).toBe('health');
  });
});

// ---------------------------------------------------------------------------
// Quest links to chapter
// ---------------------------------------------------------------------------

describe('Quest links to chapter', () => {
  let testStore: TestGameStore;
  let seasonId: string;

  beforeEach(() => {
    testStore = createTestGameStore({ persist: false });
    const { store } = testStore;

    seasonId = store.getState().addSeason({
      name: 'Linked Quest Season',
      category: 'work',
      status: 'active',
      level: 1,
      experience: 0,
      chapters: [],
      startDate: '2026-04-01',
    });

    store.getState().updateSeason(seasonId, {
      chapters: [
        { id: 'ch-alpha', title: 'Alpha Chapter', order: 1, progress: 0, status: 'active', linkedQuests: [] },
      ],
    });
  });

  it('addQuest with seasonId and linkedChapterId stores the quest with correct links', () => {
    const { store } = testStore;

    const questId = store.getState().addQuest({
      title: 'Build Auth System',
      status: 'active',
      progress: 0,
      progressType: 'percentage',
      important: true,
      seasonId,
      linkedChapterId: 'ch-alpha',
    });

    const quest = store.getState().entities.quests.find((q) => q.id === questId);
    expect(quest).toBeDefined();
    expect(quest?.seasonId).toBe(seasonId);
    expect(quest?.linkedChapterId).toBe('ch-alpha');
    expect(quest?.title).toBe('Build Auth System');
  });

  it('addQuest creates a quest.created event', () => {
    const { store } = testStore;

    store.getState().addQuest({
      title: 'Deploy to Production',
      status: 'active',
      progress: 0,
      progressType: 'percentage',
      important: false,
      seasonId,
      linkedChapterId: 'ch-alpha',
    });

    const events = store.getState().execution.events;
    const questCreatedEvent = events.find((e) => e.type === 'quest.created');
    expect(questCreatedEvent).toBeDefined();
    expect(questCreatedEvent?.entity.type).toBe('quest');
    expect(questCreatedEvent?.entity.name).toBe('Deploy to Production');
  });

  it('quest id starts with mq prefix', () => {
    const { store } = testStore;

    const questId = store.getState().addQuest({
      title: 'ID Prefix Test',
      status: 'active',
      progress: 0,
      progressType: 'percentage',
      important: false,
    });

    expect(questId).toMatch(/^mq/);
  });
});

// ---------------------------------------------------------------------------
// Task links to quest
// ---------------------------------------------------------------------------

describe('Task links to quest', () => {
  let testStore: TestGameStore;
  let questId: string;

  beforeEach(() => {
    testStore = createTestGameStore({ persist: false });
    const { store } = testStore;

    questId = store.getState().addQuest({
      title: 'Parent Quest',
      status: 'active',
      progress: 0,
      progressType: 'percentage',
      important: true,
    });
  });

  it('addTask with linkedMainQuestId stores task with correct quest link', () => {
    const { store } = testStore;

    const taskId = store.getState().addTask({
      name: 'Implement login flow',
      important: true,
      effort: 'medium',
      taskType: 'creative',
      linkType: 'mainQuest',
      linkedMainQuestId: questId,
    });

    const task = store.getState().entities.tasks.find((t) => t.id === taskId);
    expect(task).toBeDefined();
    expect(task?.linkedMainQuestId).toBe(questId);
    expect(task?.name).toBe('Implement login flow');
    expect(task?.status).toBe('todo');
    expect(task?.completed).toBe(false);
  });

  it('multiple tasks can link to the same quest', () => {
    const { store } = testStore;

    store.getState().addTask({
      name: 'Task A',
      important: false,
      effort: 'quick',
      taskType: 'creative',
      linkType: 'mainQuest',
      linkedMainQuestId: questId,
    });

    store.getState().addTask({
      name: 'Task B',
      important: false,
      effort: 'quick',
      taskType: 'tax',
      linkType: 'mainQuest',
      linkedMainQuestId: questId,
    });

    const linkedTasks = store.getState().entities.tasks.filter(
      (t) => t.linkedMainQuestId === questId
    );
    expect(linkedTasks.length).toBeGreaterThanOrEqual(2);
  });

  it('addTask auto-generates id with task prefix', () => {
    const { store } = testStore;

    const taskId = store.getState().addTask({
      name: 'Prefix Check Task',
      important: false,
      effort: 'quick',
      taskType: 'maintenance',
      linkType: 'mainQuest',
      linkedMainQuestId: questId,
    });

    expect(taskId).toMatch(/^task/);
  });
});

// ---------------------------------------------------------------------------
// Season values (multi-badge) — Phase 1 of the flatten-season-quest design.
// Validates that addSeason/updateSeason maintain the values invariant and keep
// the legacy `category` field synced to values[0].
// Spec: docs/superpowers/specs/2026-05-05-flatten-season-quest-values-design.md
// ---------------------------------------------------------------------------

describe('Season values (multi-badge)', () => {
  let valuesStore: TestGameStore;

  beforeEach(() => {
    valuesStore = createTestGameStore({ persist: false });
  });

  it('addSeason persists values array verbatim and syncs category to values[0]', () => {
    const { store } = valuesStore;

    const seasonId = store.getState().addSeason({
      name: 'Multi-value Season',
      category: 'career',
      values: ['career', 'connect'],
      description: '',
      status: 'active',
      level: 1,
      experience: 0,
      chapters: [],
      startDate: '2026-05-05',
      important: false,
    });

    const created = store.getState().entities.seasons.find((s) => s.id === seasonId)!;
    expect(created.values).toEqual(['career', 'connect']);
    expect(created.category).toBe('career'); // synced to values[0]
  });

  it('addSeason falls back to [category] when values omitted', () => {
    const { store } = valuesStore;

    const seasonId = store.getState().addSeason({
      name: 'Legacy caller',
      category: 'explore',
      // values intentionally omitted — caller relies on legacy category-only path
      description: '',
      status: 'active',
      level: 1,
      experience: 0,
      chapters: [],
      startDate: '2026-05-05',
      important: false,
    } as any);

    const created = store.getState().entities.seasons.find((s) => s.id === seasonId)!;
    expect(created.values).toEqual(['explore']);
    expect(created.category).toBe('explore');
  });

  it('updateSeason values syncs category to values[0]', () => {
    const { store } = valuesStore;
    const seasonId = store.getState().addSeason({
      name: 'Single',
      category: 'career',
      values: ['career'],
      description: '',
      status: 'active',
      level: 1,
      experience: 0,
      chapters: [],
      startDate: '2026-05-05',
      important: false,
    });

    store.getState().updateSeason(seasonId, { values: ['explore', 'connect'] });

    const updated = store.getState().entities.seasons.find((s) => s.id === seasonId)!;
    expect(updated.values).toEqual(['explore', 'connect']);
    expect(updated.category).toBe('explore');
  });

  it('updateSeason rejects empty values patches (preserves invariant)', () => {
    const { store } = valuesStore;
    const seasonId = store.getState().addSeason({
      name: 'Original',
      category: 'career',
      values: ['career', 'connect'],
      description: '',
      status: 'active',
      level: 1,
      experience: 0,
      chapters: [],
      startDate: '2026-05-05',
      important: false,
    });

    // Empty array should be stripped — values must remain non-empty per type contract.
    store.getState().updateSeason(seasonId, { values: [] });

    const after = store.getState().entities.seasons.find((s) => s.id === seasonId)!;
    expect(after.values).toEqual(['career', 'connect']); // unchanged
    expect(after.category).toBe('career'); // unchanged
  });
});
