import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useTaskModals } from '../features/daily/hooks/useTaskModals';
import type { CustomTask } from '../types/task';

function makeTask(overrides: Partial<CustomTask> = {}): CustomTask {
  return {
    id: 't1',
    name: 'Sample task',
    taskType: 'tax',
    effort: 'quick',
    important: false,
    linkType: 'none',
    completed: false,
    createdAt: '2026-01-01T00:00:00Z',
    status: 'todo',
    ...overrides,
  } as CustomTask;
}

function makeDeps(overrides: Partial<Parameters<typeof useTaskModals>[0]> = {}) {
  return {
    customTasks: [],
    addTask: vi.fn().mockReturnValue('new-id'),
    updateTask: vi.fn(),
    deleteTask: vi.fn(),
    archiveTask: vi.fn(),
    completeTask: vi.fn(),
    convertTaskToQuest: vi.fn(),
    ...overrides,
  };
}

describe('useTaskModals', () => {
  it('starts with all modals closed and no pending state', () => {
    const { result } = renderHook(() => useTaskModals(makeDeps()));
    expect(result.current.isFormModalOpen).toBe(false);
    expect(result.current.isReviewModalOpen).toBe(false);
    expect(result.current.isDeleteModalOpen).toBe(false);
    expect(result.current.isDoDModalOpen).toBe(false);
    expect(result.current.editingTask).toBeNull();
    expect(result.current.completingTask).toBeNull();
    expect(result.current.confirmState).toBeNull();
  });

  it('openAddModal opens form with no editingTask', () => {
    const { result } = renderHook(() => useTaskModals(makeDeps()));
    act(() => result.current.openAddModal());
    expect(result.current.isFormModalOpen).toBe(true);
    expect(result.current.editingTask).toBeNull();
  });

  it('openEditModal opens form with editingTask set', () => {
    const { result } = renderHook(() => useTaskModals(makeDeps()));
    const task = makeTask();
    act(() => result.current.openEditModal(task));
    expect(result.current.isFormModalOpen).toBe(true);
    expect(result.current.editingTask).toBe(task);
  });

  it('submitForm routes to updateTask when editing, addTask when adding', () => {
    const deps = makeDeps();
    const { result } = renderHook(() => useTaskModals(deps));

    act(() => result.current.submitForm({ name: 'fresh' }));
    expect(deps.addTask).toHaveBeenCalledWith({ name: 'fresh' });
    expect(deps.updateTask).not.toHaveBeenCalled();

    const existing = makeTask({ id: 'edit-me' });
    act(() => result.current.openEditModal(existing));
    act(() => result.current.submitForm({ name: 'updated' }));
    expect(deps.updateTask).toHaveBeenCalledWith('edit-me', { name: 'updated' });
  });

  it('handleComplete opens review modal for an incomplete task', () => {
    const task = makeTask({ id: 't1', completed: false });
    const deps = makeDeps({ customTasks: [task] });
    const { result } = renderHook(() => useTaskModals(deps));

    act(() => result.current.handleComplete('t1'));
    expect(result.current.isReviewModalOpen).toBe(true);
    expect(result.current.completingTask).toBe(task);
    expect(deps.updateTask).not.toHaveBeenCalled();
  });

  it('handleComplete uncompletes an already-completed task without opening review', () => {
    const task = makeTask({ id: 't1', completed: true });
    const deps = makeDeps({ customTasks: [task] });
    const { result } = renderHook(() => useTaskModals(deps));

    act(() => result.current.handleComplete('t1'));
    expect(result.current.isReviewModalOpen).toBe(false);
    expect(deps.updateTask).toHaveBeenCalledWith('t1', { completed: false, completedAt: undefined });
  });

  it('submitReview calls completeTask + archiveTask, but not before review opens', () => {
    const task = makeTask({ id: 't42' });
    const deps = makeDeps({ customTasks: [task] });
    const { result } = renderHook(() => useTaskModals(deps));

    act(() => result.current.handleComplete('t42'));
    act(() =>
      result.current.submitReview({
        taskId: 't42',
        review: 'went well',
        actualTime: 30,
        actualEnergy: 2,
        satisfaction: 4,
      })
    );

    expect(deps.completeTask).toHaveBeenCalledWith('t42', 'went well', 2, 30, 4, undefined);
    expect(deps.archiveTask).toHaveBeenCalledWith('t42');
  });

  it('confirmDelete deletes the queued task and closes the modal', () => {
    const deps = makeDeps();
    const { result } = renderHook(() => useTaskModals(deps));

    act(() => result.current.openDeleteModal('to-delete'));
    expect(result.current.isDeleteModalOpen).toBe(true);

    act(() => result.current.confirmDelete());
    expect(deps.deleteTask).toHaveBeenCalledWith('to-delete');
    expect(result.current.isDeleteModalOpen).toBe(false);
  });

  it('requestConvertToQuest then confirm calls convertTaskToQuest with the right id', () => {
    const deps = makeDeps();
    const { result } = renderHook(() => useTaskModals(deps));

    act(() => result.current.requestConvertToQuest('q-7'));
    expect(result.current.confirmState?.type).toBe('convertToQuest');

    act(() => result.current.confirmConvertToQuest());
    expect(deps.convertTaskToQuest).toHaveBeenCalledWith('q-7');
    expect(result.current.confirmState).toBeNull();
  });

  it('confirmDoDComplete forwards to review flow and clears DoD state', () => {
    const task = makeTask({ id: 'dod-1' });
    const { result } = renderHook(() => useTaskModals(makeDeps()));

    act(() => result.current.requestDoDComplete(task));
    expect(result.current.isDoDModalOpen).toBe(true);
    expect(result.current.dodCompletingTask).toBe(task);

    act(() => result.current.confirmDoDComplete());
    expect(result.current.isDoDModalOpen).toBe(false);
    expect(result.current.dodCompletingTask).toBeNull();
    expect(result.current.isReviewModalOpen).toBe(true);
    expect(result.current.completingTask).toBe(task);
  });

  it('addMoreDoD appends checklist items via updateTask and closes the modal', () => {
    const existing = [
      { id: 'a', text: 'first', completed: true },
    ];
    const task = makeTask({ id: 'dod-2', checklist: existing });
    const deps = makeDeps();
    const { result } = renderHook(() => useTaskModals(deps));

    act(() => result.current.requestDoDComplete(task));
    act(() => result.current.addMoreDoD(['second', 'third']));

    expect(deps.updateTask).toHaveBeenCalledOnce();
    const [id, patch] = vi.mocked(deps.updateTask).mock.calls[0];
    expect(id).toBe('dod-2');
    expect(patch.checklist).toHaveLength(3);
    expect(patch.checklist![0]).toEqual(existing[0]);
    expect(patch.checklist![1].text).toBe('second');
    expect(patch.checklist![1].completed).toBe(false);
    expect(patch.checklist![2].text).toBe('third');
    expect(result.current.isDoDModalOpen).toBe(false);
  });
});
