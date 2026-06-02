import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useDirtyClose } from '../hooks/useDirtyClose';

describe('useDirtyClose', () => {
  it('starts with confirm hidden', () => {
    const onForceClose = vi.fn();
    const { result } = renderHook(() =>
      useDirtyClose({ getSnapshot: () => 'a', onForceClose })
    );
    expect(result.current.showConfirm).toBe(false);
  });

  it('forceCloses immediately when no baseline captured', () => {
    const onForceClose = vi.fn();
    const { result } = renderHook(() =>
      useDirtyClose({ getSnapshot: () => 'modified', onForceClose })
    );

    act(() => {
      result.current.requestClose();
    });

    expect(onForceClose).toHaveBeenCalledOnce();
    expect(result.current.showConfirm).toBe(false);
  });

  it('forceCloses when current snapshot matches baseline', () => {
    const snapshot = 'initial';
    const onForceClose = vi.fn();
    const { result } = renderHook(() =>
      useDirtyClose({ getSnapshot: () => snapshot, onForceClose })
    );

    act(() => {
      result.current.captureBaseline();
    });

    act(() => {
      result.current.requestClose();
    });

    expect(onForceClose).toHaveBeenCalledOnce();
    expect(result.current.showConfirm).toBe(false);
  });

  it('shows confirm when current snapshot differs from baseline', () => {
    let snapshot = 'initial';
    const onForceClose = vi.fn();
    const { result } = renderHook(() =>
      useDirtyClose({ getSnapshot: () => snapshot, onForceClose })
    );

    act(() => {
      result.current.captureBaseline();
    });

    snapshot = 'modified';
    act(() => {
      result.current.requestClose();
    });

    expect(result.current.showConfirm).toBe(true);
    expect(onForceClose).not.toHaveBeenCalled();
  });

  it('cancelConfirm hides confirm without closing', () => {
    let snapshot = 'a';
    const onForceClose = vi.fn();
    const { result } = renderHook(() =>
      useDirtyClose({ getSnapshot: () => snapshot, onForceClose })
    );

    act(() => {
      result.current.captureBaseline();
    });
    snapshot = 'b';
    act(() => {
      result.current.requestClose();
    });
    expect(result.current.showConfirm).toBe(true);

    act(() => {
      result.current.cancelConfirm();
    });

    expect(result.current.showConfirm).toBe(false);
    expect(onForceClose).not.toHaveBeenCalled();
  });

  it('forceClose hides confirm and calls onForceClose', () => {
    let snapshot = 'a';
    const onForceClose = vi.fn();
    const { result } = renderHook(() =>
      useDirtyClose({ getSnapshot: () => snapshot, onForceClose })
    );

    act(() => {
      result.current.captureBaseline();
    });
    snapshot = 'b';
    act(() => {
      result.current.requestClose();
    });
    expect(result.current.showConfirm).toBe(true);

    act(() => {
      result.current.forceClose();
    });

    expect(result.current.showConfirm).toBe(false);
    expect(onForceClose).toHaveBeenCalledOnce();
  });

  it('captureBaseline accepts an explicit snapshot string (avoids race with form reset)', () => {
    let snapshot = 'stale-initial';
    const onForceClose = vi.fn();
    const { result } = renderHook(() =>
      useDirtyClose({ getSnapshot: () => snapshot, onForceClose })
    );

    // Caller has loaded its own merged value and passes it explicitly,
    // even though getSnapshot would return something different right now.
    act(() => {
      result.current.captureBaseline('merged-from-localstorage');
    });

    snapshot = 'merged-from-localstorage';
    act(() => {
      result.current.requestClose();
    });

    expect(onForceClose).toHaveBeenCalledOnce();
    expect(result.current.showConfirm).toBe(false);
  });

  it('re-captureBaseline resets dirty detection (e.g. after async data load)', () => {
    let snapshot = 'a';
    const onForceClose = vi.fn();
    const { result } = renderHook(() =>
      useDirtyClose({ getSnapshot: () => snapshot, onForceClose })
    );

    act(() => {
      result.current.captureBaseline();
    });
    snapshot = 'b';
    act(() => {
      result.current.captureBaseline();
    });

    act(() => {
      result.current.requestClose();
    });

    expect(onForceClose).toHaveBeenCalledOnce();
  });
});
