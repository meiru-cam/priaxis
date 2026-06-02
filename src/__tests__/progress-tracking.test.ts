import { describe, it, expect } from 'vitest';

import { createTestGameStore } from './helpers/create-test-store';

describe('progressTracking.linkedTasksCount', () => {
  it('counts tasks linked to a quest when tasks are added', () => {
    const { store } = createTestGameStore({ persist: false });
    store.setState((s) => ({
      entities: { ...s.entities, quests: ([{
        id: 'q1',
        title: 'q',
        status: 'active',
        progress: 0,
        important: false,
        createdAt: '2026-04-12T00:00:00Z',
      }]) as any },
    }));

    for (const id of ['t1', 't2', 't3']) {
      store.getState().addTask({
        name: id,
        important: false,
        effort: 'medium',
        taskType: 'tax',
        linkType: 'mainQuest',
        linkedMainQuestId: 'q1',
      } as any);
    }

    const quest = store.getState().entities.quests.find((q) => q.id === 'q1');
    expect(quest?.progressTracking?.linkedTasksCount).toBe(3);
    expect(quest?.progressTracking?.completedTasksCount).toBe(0);
  });

  it('increments completedTasksCount when a linked task completes', () => {
    const { store } = createTestGameStore({ persist: false });
    store.setState((s) => ({
      entities: { ...s.entities, quests: ([{
        id: 'q1',
        title: 'q',
        status: 'active',
        progress: 0,
        important: false,
        createdAt: '2026-04-12T00:00:00Z',
      }]) as any },
    }));

    const taskId = store.getState().addTask({
      name: 't1',
      important: false,
      effort: 'medium',
      taskType: 'tax',
      linkType: 'mainQuest',
      linkedMainQuestId: 'q1',
    } as any);

    store.getState().completeTask(taskId);

    const quest = store.getState().entities.quests.find((q) => q.id === 'q1');
    expect(quest?.progressTracking?.linkedTasksCount).toBe(1);
    expect(quest?.progressTracking?.completedTasksCount).toBe(1);
  });

  it('decrements linkedTasksCount when a linked task is deleted', () => {
    const { store } = createTestGameStore({ persist: false });
    store.setState((s) => ({
      entities: { ...s.entities, quests: ([{
        id: 'q1',
        title: 'q',
        status: 'active',
        progress: 0,
        important: false,
        createdAt: '2026-04-12T00:00:00Z',
      }]) as any },
    }));

    const id1 = store.getState().addTask({
      name: 't1', important: false, effort: 'medium', taskType: 'tax',
      linkType: 'mainQuest', linkedMainQuestId: 'q1',
    } as any);
    store.getState().addTask({
      name: 't2', important: false, effort: 'medium', taskType: 'tax',
      linkType: 'mainQuest', linkedMainQuestId: 'q1',
    } as any);

    expect(
      store.getState().entities.quests.find((q) => q.id === 'q1')?.progressTracking?.linkedTasksCount
    ).toBe(2);

    store.getState().deleteTask(id1);

    const quest = store.getState().entities.quests.find((q) => q.id === 'q1');
    expect(quest?.progressTracking?.linkedTasksCount).toBe(1);
  });

  it('updates progressTracking when a task is re-linked via updateTask', () => {
    const { store } = createTestGameStore({ persist: false });
    store.setState((s) => ({
      entities: { ...s.entities, quests: ([
        {
          id: 'q1', title: 'q1', status: 'active', progress: 0,
          important: false, createdAt: '2026-04-12T00:00:00Z',
        },
        {
          id: 'q2', title: 'q2', status: 'active', progress: 0,
          important: false, createdAt: '2026-04-12T00:00:00Z',
        },
      ]) as any },
    }));

    const id = store.getState().addTask({
      name: 't1', important: false, effort: 'medium', taskType: 'tax',
      linkType: 'mainQuest', linkedMainQuestId: 'q1',
    } as any);

    expect(
      store.getState().entities.quests.find((q) => q.id === 'q1')?.progressTracking?.linkedTasksCount
    ).toBe(1);

    store.getState().updateTask(id, {
      linkType: 'mainQuest',
      linkedMainQuestId: 'q2',
    } as any);

    expect(
      store.getState().entities.quests.find((q) => q.id === 'q1')?.progressTracking?.linkedTasksCount
    ).toBe(0);
    expect(
      store.getState().entities.quests.find((q) => q.id === 'q2')?.progressTracking?.linkedTasksCount
    ).toBe(1);
  });

  it('keeps archived linked tasks in linkedTasksCount and credits completed ones', () => {
    // recalculateQuestProgress now includes archived tasks. Without this, a
    // completed-then-archived task would shrink the denominator and progress
    // would collapse to 0% the moment the user archived their finished work.
    const { store } = createTestGameStore({ persist: false });
    store.setState((s) => ({
      entities: { ...s.entities, quests: ([{
        id: 'q1', title: 'q', status: 'active', progress: 0,
        important: false, createdAt: '2026-04-12T00:00:00Z',
      }]) as any },
    }));

    const id = store.getState().addTask({
      name: 't1', important: false, effort: 'medium', taskType: 'tax',
      linkType: 'mainQuest', linkedMainQuestId: 'q1',
    } as any);

    expect(
      store.getState().entities.quests.find((q) => q.id === 'q1')?.progressTracking?.linkedTasksCount
    ).toBe(1);

    store.getState().completeTask(id);
    store.getState().archiveTask(id);

    const quest = store.getState().entities.quests.find((q) => q.id === 'q1');
    expect(quest?.progressTracking?.linkedTasksCount).toBe(1);
    expect(quest?.progressTracking?.completedTasksCount).toBe(1);
    expect(quest?.progress).toBe(100);
  });
});
