/**
 * Integration tests for the bidirectional DoD ↔ task sync.
 *
 * Drives the real `useGameStore` to verify:
 * - Forward sync (updateQuest with new DoD → tasks added/removed)
 * - Reverse sync (addTask/updateTask/deleteTask → DoD updated)
 * - Loop prevention (forward calling addTask/deleteTask doesn't recurse via reverse)
 * - Archive/unarchive interplay
 * - Parser alignment (leading-indent + various bullet styles)
 *
 * Contract per Option A (live mirror): the DoD textually mirrors the names of
 * linked active tasks. Removing a DoD line deletes the matching linked task
 * regardless of whether it was auto-generated or manually created.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { useGameStore } from '../stores/game-store';
import type { MainQuest, CustomTask } from '../types/task';

type AddQuestInput = Omit<MainQuest, 'id' | 'createdAt'>;
type AddTaskInput = Omit<CustomTask, 'id' | 'createdAt' | 'completed' | 'status'>;

const initial = useGameStore.getState();

beforeEach(() => {
  useGameStore.setState(initial);
});

function addQuest(overrides: Partial<AddQuestInput> = {}): string {
  const base: AddQuestInput = {
    title: 'Q',
    progressType: 'percentage',
    progress: 0,
    status: 'active',
    important: false,
  };
  return useGameStore.getState().addQuest({ ...base, ...overrides });
}

function getQuest(id: string): MainQuest {
  const q = useGameStore.getState().entities.quests.find((x) => x.id === id);
  if (!q) throw new Error(`quest ${id} not found`);
  return q;
}

function linkedTaskNames(questId: string): string[] {
  return useGameStore
    .getState()
    .entities.tasks.filter((t) => t.linkedMainQuestId === questId)
    .map((t) => t.name);
}

describe('DoD ↔ task bidirectional sync', () => {
  describe('forward sync (DoD edit → tasks)', () => {
    it('spawns one task per DoD line on quest creation', () => {
      const qid = addQuest({ definitionOfDone: '- A\n- B\n- C' });
      const names = linkedTaskNames(qid).sort();
      expect(names).toEqual(['A', 'B', 'C']);
    });

    it('adds new tasks when DoD lines appear via updateQuest', () => {
      const qid = addQuest({ definitionOfDone: '- A' });
      useGameStore.getState().updateQuest(qid, { definitionOfDone: '- A\n- B' });
      expect(linkedTaskNames(qid).sort()).toEqual(['A', 'B']);
    });

    it('removes ALL linked tasks (manual + auto) when their line is removed', () => {
      // Create quest, then manually add a task linked to it.
      const qid = addQuest({ title: 'Quest', definitionOfDone: '- A' });
      const manualBase: AddTaskInput = {
        name: 'Manual',
        effort: 'medium',
        important: false,
        taskType: 'tax',
        linkType: 'mainQuest',
        linkedMainQuestId: qid,
      };
      useGameStore.getState().addTask(manualBase);
      expect(linkedTaskNames(qid).sort()).toEqual(['A', 'Manual']);

      // Editing DoD to only contain "A" deletes the manual task too (Option A
      // destructive contract).
      useGameStore.getState().updateQuest(qid, { definitionOfDone: '- A' });
      expect(linkedTaskNames(qid).sort()).toEqual(['A']);
    });

    it('unarchives an archived task whose name matches a re-added DoD line', () => {
      const qid = addQuest({ definitionOfDone: '- A' });
      const taskA = useGameStore.getState().entities.tasks.find((t) => t.name === 'A');
      expect(taskA).toBeDefined();
      // Archive the task; DoD line gets pruned by the reverse-sync archive hook.
      useGameStore.getState().archiveTask(taskA!.id);
      expect(linkedTaskNames(qid)).toEqual([]);
      expect(getQuest(qid).definitionOfDone).not.toContain('A');

      // Restoring the DoD line should unarchive A, not create a duplicate.
      useGameStore.getState().updateQuest(qid, { definitionOfDone: '- A' });
      const linked = linkedTaskNames(qid);
      expect(linked).toEqual(['A']);
      const archived = useGameStore
        .getState()
        .archive.tasks.filter((t) => t.linkedMainQuestId === qid);
      expect(archived).toEqual([]);
    });
  });

  describe('reverse sync (task ops → DoD)', () => {
    it('appends the task name to DoD when a new task is linked', () => {
      const qid = addQuest({ definitionOfDone: '- A' });
      useGameStore.getState().addTask({
        name: 'B',
        effort: 'quick',
        important: false,
        taskType: 'tax',
        linkType: 'mainQuest',
        linkedMainQuestId: qid,
      });
      expect(getQuest(qid).definitionOfDone).toBe('- A\n- B');
    });

    it('removes the DoD line when a linked task is deleted', () => {
      const qid = addQuest({ definitionOfDone: '- A\n- B' });
      const taskA = useGameStore.getState().entities.tasks.find((t) => t.name === 'A');
      useGameStore.getState().deleteTask(taskA!.id);
      expect(getQuest(qid).definitionOfDone).toBe('- B');
    });

    it('removes the DoD line when a linked task is archived', () => {
      const qid = addQuest({ definitionOfDone: '- A\n- B' });
      const taskA = useGameStore.getState().entities.tasks.find((t) => t.name === 'A');
      useGameStore.getState().archiveTask(taskA!.id);
      expect(getQuest(qid).definitionOfDone).toBe('- B');
    });

    it('renames the DoD line when a linked task is renamed', () => {
      const qid = addQuest({ definitionOfDone: '- A\n- B' });
      const taskA = useGameStore.getState().entities.tasks.find((t) => t.name === 'A');
      useGameStore.getState().updateTask(taskA!.id, { name: 'A-prime' });
      expect(getQuest(qid).definitionOfDone).toBe('- A-prime\n- B');
    });

    it('moves the DoD line when a task is re-linked to a different quest', () => {
      const qid1 = addQuest({ title: 'Q1', definitionOfDone: '- A' });
      const qid2 = addQuest({ title: 'Q2', definitionOfDone: '' });
      const taskA = useGameStore.getState().entities.tasks.find((t) => t.name === 'A');
      useGameStore.getState().updateTask(taskA!.id, { linkedMainQuestId: qid2 });
      expect(getQuest(qid1).definitionOfDone).toBe('');
      expect(getQuest(qid2).definitionOfDone).toBe('- A');
    });

    it('removes the DoD line when a task is unlinked via linkType=none', () => {
      const qid = addQuest({ definitionOfDone: '- A' });
      const taskA = useGameStore.getState().entities.tasks.find((t) => t.name === 'A');
      useGameStore.getState().updateTask(taskA!.id, { linkType: 'none' });
      expect(getQuest(qid).definitionOfDone).toBe('');
      const stillLinked = useGameStore
        .getState()
        .entities.tasks.find((t) => t.id === taskA!.id);
      expect(stillLinked?.linkedMainQuestId).toBeUndefined();
    });
  });

  describe('loop prevention', () => {
    it('updateQuest with new DoD spawns tasks without duplicating DoD lines', () => {
      // Forward sync calls addTask, which would naively trigger reverse
      // sync's appendNameToDod → if not idempotent, the DoD would be
      // appended-to and grow on every spawn.
      const qid = addQuest({ definitionOfDone: '' });
      useGameStore.getState().updateQuest(qid, { definitionOfDone: '- foo\n- bar' });
      expect(getQuest(qid).definitionOfDone).toBe('- foo\n- bar');
      expect(linkedTaskNames(qid).sort()).toEqual(['bar', 'foo']);
    });

    it('updateQuest removing a DoD line deletes the task without re-adding', () => {
      const qid = addQuest({ definitionOfDone: '- foo\n- bar' });
      useGameStore.getState().updateQuest(qid, { definitionOfDone: '- foo' });
      expect(getQuest(qid).definitionOfDone).toBe('- foo');
      expect(linkedTaskNames(qid)).toEqual(['foo']);
    });
  });

  describe('parser alignment (forward vs reverse)', () => {
    it('handles colons in task names without forward-sync deleting them', () => {
      // The forward parser only drops colon-bearing lines that have no list
      // prefix. Reverse-sync always writes "- name", so this is round-trip safe.
      const qid = addQuest({ definitionOfDone: '' });
      useGameStore.getState().addTask({
        name: 'Strategy review: Q3 OKR',
        effort: 'medium',
        important: false,
        taskType: 'tax',
        linkType: 'mainQuest',
        linkedMainQuestId: qid,
      });
      // Round-trip the DoD through updateQuest — task should survive.
      const dod = getQuest(qid).definitionOfDone || '';
      useGameStore.getState().updateQuest(qid, { definitionOfDone: dod });
      expect(linkedTaskNames(qid)).toEqual(['Strategy review: Q3 OKR']);
    });

    it('handles leading-indent DoD lines on the reverse path', () => {
      // Forward parser trims before matching prefix. Reverse `lineContent`
      // does the same after the parser alignment fix, so deleting a task
      // should find and remove "  - foo" too.
      const qid = addQuest({ definitionOfDone: '  - foo\n- bar' });
      // Forward sync already normalized this; both names should be linked.
      const fooTask = useGameStore.getState().entities.tasks.find((t) => t.name === 'foo');
      expect(fooTask).toBeDefined();
      useGameStore.getState().deleteTask(fooTask!.id);
      // After deletion, "foo" should be gone from the DoD even though the
      // original line had leading indent.
      const dod = getQuest(qid).definitionOfDone || '';
      expect(dod).not.toContain('foo');
      expect(dod).toContain('bar');
    });
  });
});
