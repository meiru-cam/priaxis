/**
 * useDraftPersist — localStorage-backed form draft persistence.
 *
 * Owns: the try/catch wrappers, the optional auto-save effect, and the
 * validate-or-reject parse step. The modal keeps ownership of building
 * defaults, merging draft over defaults, and applying merged values to
 * form state — those steps are feature-specific.
 *
 * Two modes:
 * - Auto-save: pass `getValue` + `watchedValue`. Hook re-saves whenever
 *   `watchedValue` changes while `isOpen`.
 * - Manual save: pass `getValue` only and call `save()` yourself
 *   (Season wizard's Cmd+S / explicit "Save" button).
 */

import { useCallback, useEffect, useRef } from 'react';

export interface UseDraftPersistOptions<T> {
  draftKey: string;
  isOpen: boolean;
  /** Returns the current value to persist. Required for `save()` and auto-save. */
  getValue?: () => T;
  /** Auto-save fires when this changes. Omit to disable auto-save. */
  watchedValue?: unknown;
  /** Optional guard. Return null to discard a malformed draft. */
  validate?: (raw: unknown) => T | null;
}

export interface UseDraftPersistReturn<T> {
  /** Read + parse + (optionally) validate. Returns null on missing/malformed/rejected. */
  loadDraft: () => T | null;
  /** Write current `getValue()` to localStorage. No-op if `getValue` not provided. */
  save: () => void;
  /** Remove the draft entry. */
  clear: () => void;
  /**
   * Arm a one-shot skip on the next auto-save fire. Call right after any
   * programmatic `reset()` so the watchedValue change it produces isn't
   * laundered into the draft — otherwise context-dependent defaults
   * (e.g. a pre-filled `linkedMainQuestId` from "+ Add task to quest X")
   * leak into the next plain open after a refresh.
   */
  markFormReset: () => void;
}

export function useDraftPersist<T>(options: UseDraftPersistOptions<T>): UseDraftPersistReturn<T> {
  const { draftKey, isOpen, watchedValue } = options;
  // `getValue` is read through `optionsRef.current` inside `save()` and the
  // auto-save effect, so the latest closure is always used.

  // Latest closures, read from event handlers / effects
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });

  const loadDraft = useCallback((): T | null => {
    try {
      const raw = localStorage.getItem(draftKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const validateFn = optionsRef.current.validate;
      if (validateFn) {
        return validateFn(parsed);
      }
      return parsed as T;
    } catch {
      return null;
    }
  }, [draftKey]);

  const save = useCallback(() => {
    const get = optionsRef.current.getValue;
    if (!get) return;
    try {
      localStorage.setItem(draftKey, JSON.stringify(get()));
    } catch {
      // Ignore quota / serialization errors silently
    }
  }, [draftKey]);

  const clear = useCallback(() => {
    try {
      localStorage.removeItem(draftKey);
    } catch {
      // Ignore
    }
  }, [draftKey]);

  // Auto-save when watchedValue changes. Persists only real user edits.
  //
  // Two failure modes the skip ref guards against:
  //
  //  1. **Re-open without unmount.** A modal whose React key is unchanged
  //     (e.g. consecutive "+ New Task") keeps whatever RHF/local state was
  //     left over from the previous submit. On the first render after
  //     `isOpen` flips true, watchedValue still reflects that stale state.
  //     Skipping that fire lets the consumer's reset effect own the initial
  //     value instead of laundering the stale state through localStorage.
  //
  //  2. **Post-reset fire.** The consumer's reset effect calls
  //     `reset(finalDraft)`, which schedules a re-render with a new
  //     watchedValue identity. Without a second skip, that fire would
  //     persist `finalDraft` — including context-dependent defaults like
  //     a pre-filled `linkedMainQuestId` from "+ Add task to quest X".
  //     If the user then refreshed, opening a plain "+ New Task" would
  //     resurrect that linked quest. `markFormReset()` (called by
  //     `captureBaseline` in `useFormModalLifecycle`) re-arms the skip
  //     right after reset, so the post-reset fire is also dropped.
  //
  // After both skips fire, subsequent watchedValue changes (real user
  // typing or programmatic `setValue` with `shouldDirty: true`) save
  // normally.
  const skipNextAutoSaveRef = useRef(true);
  const markFormReset = useCallback(() => {
    skipNextAutoSaveRef.current = true;
  }, []);

  useEffect(() => {
    if (!isOpen) {
      skipNextAutoSaveRef.current = true;
      return;
    }
    if (skipNextAutoSaveRef.current) {
      skipNextAutoSaveRef.current = false;
      return;
    }
    if (watchedValue === undefined) return;
    if (!optionsRef.current.getValue) return;
    save();
    // We intentionally trigger on watchedValue identity change.
    // `save` is stable as a function of `draftKey` (already a dep).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, draftKey, watchedValue]);

  return { loadDraft, save, clear, markFormReset };
}
