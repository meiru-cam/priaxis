import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useDraftPersist } from '../hooks/useDraftPersist';

const KEY = 'test-draft-key';

describe('useDraftPersist', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('loadDraft returns null when key is absent', () => {
    const { result } = renderHook(() =>
      useDraftPersist<{ name: string }>({ draftKey: KEY, isOpen: true })
    );
    expect(result.current.loadDraft()).toBeNull();
  });

  it('loadDraft returns parsed JSON when present', () => {
    localStorage.setItem(KEY, JSON.stringify({ name: 'hi' }));
    const { result } = renderHook(() =>
      useDraftPersist<{ name: string }>({ draftKey: KEY, isOpen: true })
    );
    expect(result.current.loadDraft()).toEqual({ name: 'hi' });
  });

  it('loadDraft returns null on malformed JSON', () => {
    localStorage.setItem(KEY, '{not-json');
    const { result } = renderHook(() =>
      useDraftPersist<{ name: string }>({ draftKey: KEY, isOpen: true })
    );
    expect(result.current.loadDraft()).toBeNull();
  });

  it('loadDraft applies validate; returns null when validate rejects', () => {
    localStorage.setItem(KEY, JSON.stringify({ wrongShape: true }));
    const validate = (raw: unknown): { name: string } | null =>
      raw && typeof (raw as { name?: unknown }).name === 'string'
        ? (raw as { name: string })
        : null;
    const { result } = renderHook(() =>
      useDraftPersist<{ name: string }>({ draftKey: KEY, isOpen: true, validate })
    );
    expect(result.current.loadDraft()).toBeNull();
  });

  it('loadDraft returns validated payload on happy path', () => {
    localStorage.setItem(KEY, JSON.stringify({ name: 'ok' }));
    const validate = (raw: unknown) => raw as { name: string };
    const { result } = renderHook(() =>
      useDraftPersist<{ name: string }>({ draftKey: KEY, isOpen: true, validate })
    );
    expect(result.current.loadDraft()).toEqual({ name: 'ok' });
  });

  it('save writes getValue() result to localStorage', () => {
    let snapshot = { count: 1 };
    const { result } = renderHook(() =>
      useDraftPersist<{ count: number }>({
        draftKey: KEY,
        isOpen: true,
        getValue: () => snapshot,
      })
    );

    act(() => {
      result.current.save();
    });
    expect(localStorage.getItem(KEY)).toBe(JSON.stringify({ count: 1 }));

    snapshot = { count: 5 };
    act(() => {
      result.current.save();
    });
    expect(localStorage.getItem(KEY)).toBe(JSON.stringify({ count: 5 }));
  });

  it('save is a no-op when getValue is not provided', () => {
    const { result } = renderHook(() =>
      useDraftPersist<unknown>({ draftKey: KEY, isOpen: true })
    );
    act(() => {
      result.current.save();
    });
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('save swallows quota errors', () => {
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });
    const { result } = renderHook(() =>
      useDraftPersist<{ x: number }>({
        draftKey: KEY,
        isOpen: true,
        getValue: () => ({ x: 1 }),
      })
    );

    expect(() => {
      act(() => {
        result.current.save();
      });
    }).not.toThrow();

    setItemSpy.mockRestore();
  });

  it('clear removes the entry', () => {
    localStorage.setItem(KEY, JSON.stringify({ a: 1 }));
    const { result } = renderHook(() =>
      useDraftPersist<unknown>({ draftKey: KEY, isOpen: true })
    );
    act(() => {
      result.current.clear();
    });
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('auto-saves when watchedValue changes and modal is open', () => {
    let value = { v: 1 };
    const { rerender } = renderHook(
      ({ watched }: { watched: unknown }) =>
        useDraftPersist<{ v: number }>({
          draftKey: KEY,
          isOpen: true,
          getValue: () => value,
          watchedValue: watched,
        }),
      { initialProps: { watched: 1 } }
    );

    // First auto-save fire after `isOpen` flips true is skipped so stale
    // post-submit state can't be laundered back into localStorage. The
    // consumer's reset effect owns the initial value.
    expect(localStorage.getItem(KEY)).toBeNull();

    value = { v: 2 };
    rerender({ watched: 2 });

    expect(localStorage.getItem(KEY)).toBe(JSON.stringify({ v: 2 }));
  });

  it('does not auto-save when isOpen is false', () => {
    let value = { v: 1 };
    const { rerender } = renderHook(
      ({ open, watched }: { open: boolean; watched: unknown }) =>
        useDraftPersist<{ v: number }>({
          draftKey: KEY,
          isOpen: open,
          getValue: () => value,
          watchedValue: watched,
        }),
      { initialProps: { open: false, watched: 1 } }
    );

    expect(localStorage.getItem(KEY)).toBeNull();

    value = { v: 5 };
    rerender({ open: false, watched: 2 });
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('does not auto-save when watchedValue is omitted', () => {
    const { rerender } = renderHook(
      ({ tick }: { tick: number }) => {
        // tick forces rerender but is not passed as watchedValue
        void tick;
        return useDraftPersist<{ v: number }>({
          draftKey: KEY,
          isOpen: true,
          getValue: () => ({ v: 99 }),
        });
      },
      { initialProps: { tick: 0 } }
    );

    expect(localStorage.getItem(KEY)).toBeNull();
    rerender({ tick: 1 });
    expect(localStorage.getItem(KEY)).toBeNull();
  });
});
