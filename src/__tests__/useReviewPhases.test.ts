import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useReviewPhases } from '../hooks/useReviewPhases';

describe('useReviewPhases', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts in review phase with no result', () => {
    const { result } = renderHook(() => useReviewPhases<string>());
    expect(result.current.phase).toBe('review');
    expect(result.current.analyzingStep).toBe(0);
    expect(result.current.analysisResult).toBeNull();
    expect(result.current.currentStep).toBeUndefined();
  });

  it('walks through analyzing → result with stored AI output', async () => {
    const steps = [
      { text: 'Step 1', progress: 50 },
      { text: 'Step 2', progress: 100 },
    ];
    const { result } = renderHook(() =>
      useReviewPhases<string>({ steps, stepDelayMs: 100 })
    );

    let runPromise: Promise<void>;
    act(() => {
      runPromise = result.current.runAnalysis(async () => 'ai-output');
    });

    expect(result.current.phase).toBe('analyzing');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(steps.length * 100);
      await runPromise;
    });

    expect(result.current.phase).toBe('result');
    expect(result.current.analysisResult).toBe('ai-output');
  });

  it('stores null when analyze returns null', async () => {
    const { result } = renderHook(() => useReviewPhases<string>());

    await act(async () => {
      await result.current.runAnalysis(async () => null);
    });

    expect(result.current.phase).toBe('result');
    expect(result.current.analysisResult).toBeNull();
  });

  it('catches throws and transitions to result with null', async () => {
    const { result } = renderHook(() => useReviewPhases<string>());

    await act(async () => {
      await result.current.runAnalysis(async () => {
        throw new Error('AI failed');
      });
    });

    expect(result.current.phase).toBe('result');
    expect(result.current.analysisResult).toBeNull();
  });

  it('skips animation when steps is empty', async () => {
    const { result } = renderHook(() => useReviewPhases<string>());

    await act(async () => {
      await result.current.runAnalysis(async () => 'ok');
    });

    expect(result.current.phase).toBe('result');
    expect(result.current.analysisResult).toBe('ok');
  });

  it('reset clears phase, step, and result', async () => {
    const { result } = renderHook(() => useReviewPhases<string>());

    await act(async () => {
      await result.current.runAnalysis(async () => 'ai');
    });
    expect(result.current.phase).toBe('result');

    act(() => {
      result.current.reset();
    });

    expect(result.current.phase).toBe('review');
    expect(result.current.analyzingStep).toBe(0);
    expect(result.current.analysisResult).toBeNull();
  });
});
