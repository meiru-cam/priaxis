import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useFormModalLifecycle } from '../hooks/useFormModalLifecycle';

interface TestForm {
  name: string;
  count: number;
}

beforeEach(() => {
  localStorage.clear();
});

describe('useFormModalLifecycle', () => {
  it('exposes draft + dirty-close API surface', () => {
    const { result } = renderHook(() =>
      useFormModalLifecycle<TestForm>({
        draftKey: 'test:1',
        isOpen: true,
        getValue: () => ({ name: 'a', count: 1 }),
        getSnapshot: () => '{}',
        onClose: vi.fn(),
      }),
    );

    expect(typeof result.current.loadDraft).toBe('function');
    expect(typeof result.current.saveDraft).toBe('function');
    expect(typeof result.current.clearDraft).toBe('function');
    expect(typeof result.current.captureBaseline).toBe('function');
    expect(typeof result.current.requestClose).toBe('function');
    expect(typeof result.current.cancelConfirm).toBe('function');
    expect(typeof result.current.forceClose).toBe('function');
    expect(result.current.showConfirm).toBe(false);
  });

  it('saveDraft writes via getValue, loadDraft round-trips, clearDraft removes', () => {
    const { result } = renderHook(() =>
      useFormModalLifecycle<TestForm>({
        draftKey: 'test:roundtrip',
        isOpen: true,
        getValue: () => ({ name: 'persisted', count: 42 }),
        getSnapshot: () => '{}',
        onClose: vi.fn(),
      }),
    );

    act(() => result.current.saveDraft());
    expect(JSON.parse(localStorage.getItem('test:roundtrip')!)).toEqual({ name: 'persisted', count: 42 });
    expect(result.current.loadDraft()).toEqual({ name: 'persisted', count: 42 });

    act(() => result.current.clearDraft());
    expect(localStorage.getItem('test:roundtrip')).toBeNull();
    expect(result.current.loadDraft()).toBeNull();
  });

  it('forceClose chains clearDraft then onClose, in that order', () => {
    const onClose = vi.fn();
    const order: string[] = [];

    // Spy via getValue side effect: saveDraft writes through
    const { result } = renderHook(() =>
      useFormModalLifecycle<TestForm>({
        draftKey: 'test:order',
        isOpen: true,
        getValue: () => ({ name: 'x', count: 0 }),
        getSnapshot: () => '{}',
        onClose: () => {
          order.push('close');
          // Reading at close-time confirms the draft was already cleared
          order.push(localStorage.getItem('test:order') === null ? 'cleared-first' : 'still-there');
          onClose();
        },
      }),
    );

    act(() => result.current.saveDraft());
    expect(localStorage.getItem('test:order')).not.toBeNull();

    act(() => result.current.forceClose());
    expect(order).toEqual(['close', 'cleared-first']);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('requestClose skips confirm when snapshot matches baseline', () => {
    const onClose = vi.fn();
    const { result } = renderHook(() =>
      useFormModalLifecycle<TestForm>({
        draftKey: 'test:clean',
        isOpen: true,
        getValue: () => ({ name: 'x', count: 0 }),
        getSnapshot: () => 'same',
        onClose,
      }),
    );

    act(() => result.current.captureBaseline('same'));
    act(() => result.current.requestClose());

    expect(result.current.showConfirm).toBe(false);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('requestClose opens confirm when snapshot differs from baseline', () => {
    const onClose = vi.fn();
    let snapshot = 'baseline';
    const { result } = renderHook(() =>
      useFormModalLifecycle<TestForm>({
        draftKey: 'test:dirty',
        isOpen: true,
        getValue: () => ({ name: 'x', count: 0 }),
        getSnapshot: () => snapshot,
        onClose,
      }),
    );

    act(() => result.current.captureBaseline('baseline'));
    snapshot = 'changed';
    act(() => result.current.requestClose());

    expect(result.current.showConfirm).toBe(true);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('cancelConfirm hides the prompt without closing', () => {
    const onClose = vi.fn();
    let snapshot = 'a';
    const { result } = renderHook(() =>
      useFormModalLifecycle<TestForm>({
        draftKey: 'test:cancel',
        isOpen: true,
        getValue: () => ({ name: 'x', count: 0 }),
        getSnapshot: () => snapshot,
        onClose,
      }),
    );

    act(() => result.current.captureBaseline('a'));
    snapshot = 'b';
    act(() => result.current.requestClose());
    expect(result.current.showConfirm).toBe(true);

    act(() => result.current.cancelConfirm());
    expect(result.current.showConfirm).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('auto-saves through to localStorage when watchedValue changes', () => {
    let value: TestForm = { name: 'initial', count: 0 };
    const { rerender } = renderHook(
      ({ watched }: { watched: unknown }) =>
        useFormModalLifecycle<TestForm>({
          draftKey: 'test:autosave',
          isOpen: true,
          getValue: () => value,
          watchedValue: watched,
          getSnapshot: () => '{}',
          onClose: vi.fn(),
        }),
      { initialProps: { watched: value } },
    );

    // The first auto-save fire after `isOpen` flips true is skipped (it
    // would otherwise launder stale state from a prior submit into
    // localStorage — see the regression test below). The consumer's reset
    // effect, which runs right after, is responsible for the initial value.
    expect(localStorage.getItem('test:autosave')).toBeNull();

    // Mutate the value reference and re-render with a new watched marker → saves
    value = { name: 'changed', count: 7 };
    rerender({ watched: value });
    expect(JSON.parse(localStorage.getItem('test:autosave')!)).toEqual({ name: 'changed', count: 7 });
  });

  it('does not launder stale watchedValue back into localStorage on reopen (regression)', () => {
    // Reproduces the create→create modal bug: after a successful submit
    // clears the draft and closes the modal, RHF/local state retains the
    // submitted values. When the user re-opens "+ New", the auto-save effect
    // used to fire before the reset effect ran, writing the stale values back
    // to localStorage; the reset effect would then load them and resurrect
    // the previous form contents.
    let watched: TestForm = { name: '', count: 0 };
    let isOpen = false;
    let getValueReturn: TestForm = { name: '', count: 0 };

    const { rerender } = renderHook(
      ({ isOpen, watched }: { isOpen: boolean; watched: TestForm }) =>
        useFormModalLifecycle<TestForm>({
          draftKey: 'test:reopen-stale',
          isOpen,
          getValue: () => getValueReturn,
          watchedValue: watched,
          getSnapshot: () => JSON.stringify(getValueReturn),
          onClose: vi.fn(),
        }),
      { initialProps: { isOpen, watched } },
    );

    // No save while closed
    expect(localStorage.getItem('test:reopen-stale')).toBeNull();

    // Simulate clicking "+ New" with stale post-submit state still in RHF/getValue
    isOpen = true;
    watched = { name: 'stale from prev submit', count: 42 };
    getValueReturn = { name: 'stale from prev submit', count: 42 };
    rerender({ isOpen, watched });

    // The auto-save must NOT have written the stale values back —
    // otherwise the consumer's reset effect would load them via loadDraft.
    expect(localStorage.getItem('test:reopen-stale')).toBeNull();
  });

  it('does not persist the post-reset watchedValue (regression)', () => {
    // Codex review of the initial fix found a second race: the consumer's
    // reset effect calls `reset(finalDraft)`, which schedules a re-render
    // with a new watchedValue identity. Without re-arming the skip via
    // `captureBaseline()`, the auto-save would persist `finalDraft` itself
    // — including context defaults like a pre-filled `linkedMainQuestId`
    // from "+ Add task to quest X". A later plain "+ New Task" would then
    // resurrect that linked quest from localStorage.
    let watched: TestForm = { name: '', count: 0 };
    let getValueReturn: TestForm = { name: '', count: 0 };

    const { rerender, result } = renderHook(
      ({ watched }: { watched: TestForm }) =>
        useFormModalLifecycle<TestForm>({
          draftKey: 'test:post-reset',
          isOpen: true,
          getValue: () => getValueReturn,
          watchedValue: watched,
          getSnapshot: () => JSON.stringify(getValueReturn),
          onClose: vi.fn(),
        }),
      { initialProps: { watched } },
    );

    // First fire after open is skipped.
    expect(localStorage.getItem('test:post-reset')).toBeNull();

    // Simulate the consumer's reset effect: call captureBaseline (which
    // arms the post-reset skip), then re-render with the post-reset
    // watchedValue identity that `reset(finalDraft)` would produce.
    act(() => result.current.captureBaseline('{"name":"","count":0}'));
    watched = { name: '', count: 0 }; // new identity, same content (post-reset)
    getValueReturn = { name: '', count: 0 };
    rerender({ watched });

    // No save: the captureBaseline-armed skip dropped the post-reset fire.
    expect(localStorage.getItem('test:post-reset')).toBeNull();

    // Subsequent user typing still saves normally.
    watched = { name: 'user typed', count: 1 };
    getValueReturn = { name: 'user typed', count: 1 };
    rerender({ watched });
    expect(JSON.parse(localStorage.getItem('test:post-reset')!)).toEqual({ name: 'user typed', count: 1 });
  });

  it('keeps captureBaseline stable across re-renders (regression)', () => {
    // The previous wrapper depended on the whole `dirtyClose` object, which
    // useDirtyClose recreates each render. That made `captureBaseline`
    // unstable, and consumers' reset-on-open effects (which list it as a
    // dep) re-fired every render — `reset()` then scheduled another render
    // and we'd loop until React aborted with "Maximum update depth exceeded".
    // Reproduces the "cannot link to a quest when editing a task" bug.
    let watched: TestForm = { name: '', count: 0 };
    const { result, rerender } = renderHook(
      ({ watched }: { watched: TestForm }) =>
        useFormModalLifecycle<TestForm>({
          draftKey: 'test:stable-cb',
          isOpen: true,
          getValue: () => watched,
          watchedValue: watched,
          getSnapshot: () => JSON.stringify(watched),
          onClose: vi.fn(),
        }),
      { initialProps: { watched } },
    );

    const first = result.current.captureBaseline;
    watched = { name: 'x', count: 1 };
    rerender({ watched });
    expect(result.current.captureBaseline).toBe(first);
  });

  it('validate is invoked by loadDraft and rejects malformed drafts', () => {
    const validate = vi.fn((raw: unknown): TestForm | null => {
      const r = raw as Partial<TestForm>;
      return typeof r?.name === 'string' && typeof r?.count === 'number'
        ? { name: r.name, count: r.count }
        : null;
    });

    localStorage.setItem('test:validate', JSON.stringify({ wrong: 'shape' }));

    const { result } = renderHook(() =>
      useFormModalLifecycle<TestForm>({
        draftKey: 'test:validate',
        isOpen: true,
        getValue: () => ({ name: 'x', count: 0 }),
        validate,
        getSnapshot: () => '{}',
        onClose: vi.fn(),
      }),
    );

    expect(result.current.loadDraft()).toBeNull();
    expect(validate).toHaveBeenCalledOnce();
  });
});
