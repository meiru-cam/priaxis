/**
 * useFormModalLifecycle — composes the two primitives every form modal
 * with localStorage drafts uses identically:
 *
 *   useDraftPersist   — read/save/clear localStorage draft
 *   useDirtyClose     — guard close against unsaved changes
 *
 * Why a composing hook (rather than calling both at each site): the
 * `onForceClose` wiring must always do `clearDraft(); onClose();` in
 * that order, and forgetting either side leaves stale drafts in
 * localStorage or fails to close the parent. Centralizing the wiring
 * removes the footgun.
 *
 * Cmd/Ctrl+Enter binding (`useSaveShortcut`) stays at the call site —
 * the modal needs to bind it to its post-validation submit, which has
 * to reference `clearDraft` from this hook's return, so binding the
 * shortcut here would create a temporal dead zone.
 *
 * Each modal still owns:
 *   - the form library (RHF for Task/Quest, useState for Season)
 *   - the reset-on-open effect (it has to merge `loadDraft()` into state)
 *   - the unsaved-changes prompt UI (2-button vs 3-button differs)
 *   - the save shortcut binding (one-line useSaveShortcut call)
 *
 * ORDERING CONTRACT: call `useFormModalLifecycle` *before* declaring any
 * `useEffect` that resets form state on open. React runs effects in
 * declaration order; the auto-save skip inside `useDraftPersist` relies on
 * the consumer's reset effect running *after* the skip fires. Registering
 * a reset effect earlier silently reintroduces the stale-state-leak bug
 * (see the regression test in `useFormModalLifecycle.test.ts`).
 *
 * Consumers MUST call the returned `captureBaseline()` after `reset(...)`.
 * `captureBaseline()` also re-arms a one-shot skip on the post-reset
 * auto-save fire, so the just-reset values (which may include
 * context-dependent defaults like a pre-filled `linkedMainQuestId`) are
 * NOT persisted to localStorage.
 */

import { useCallback } from 'react';
import { useDirtyClose } from './useDirtyClose';
import { useDraftPersist, type UseDraftPersistOptions } from './useDraftPersist';

export interface UseFormModalLifecycleOptions<T>
  extends Omit<UseDraftPersistOptions<T>, 'draftKey' | 'isOpen'> {
  /** localStorage key for this draft. Typically `<feature>-form-draft:<entityId|new>`. */
  draftKey: string;
  /** Whether the parent modal is open. Used to gate auto-save. */
  isOpen: boolean;
  /** Stringified current form state, for dirty-vs-baseline comparison. */
  getSnapshot: () => string;
  /** Parent's close callback. Called after `clearDraft()` on a confirmed force-close. */
  onClose: () => void;
}

export interface UseFormModalLifecycleReturn<T> {
  /** Read + parse + (optionally) validate the persisted draft. */
  loadDraft: () => T | null;
  /** Write current `getValue()` to localStorage. */
  saveDraft: () => void;
  /** Remove the draft entry. */
  clearDraft: () => void;
  /**
   * Capture the baseline against which dirtiness is measured. Call after
   * resetting form state from defaults+draft so the snapshot is stable.
   */
  captureBaseline: (snapshot?: string) => void;
  /** Wire to `<Modal onClose={requestClose}>`. */
  requestClose: () => void;
  /** Whether the unsaved-changes confirm dialog should be visible. */
  showConfirm: boolean;
  /** "Continue editing" — close confirm, leave parent open. */
  cancelConfirm: () => void;
  /** "Discard & close" — clears draft, closes parent. */
  forceClose: () => void;
}

export function useFormModalLifecycle<T>(
  options: UseFormModalLifecycleOptions<T>,
): UseFormModalLifecycleReturn<T> {
  const { draftKey, isOpen, getValue, watchedValue, validate, getSnapshot, onClose } = options;

  const draftPersist = useDraftPersist<T>({
    draftKey,
    isOpen,
    getValue,
    watchedValue,
    validate,
  });
  const { loadDraft, save: saveDraft, clear: clearDraft, markFormReset } = draftPersist;

  const handleForceClose = useCallback(() => {
    clearDraft();
    onClose();
  }, [clearDraft, onClose]);

  const dirtyClose = useDirtyClose({
    getSnapshot,
    onForceClose: handleForceClose,
  });

  // Depend on the inner stable `captureBaseline` callback, not the whole
  // `dirtyClose` object — useDirtyClose returns a fresh object literal each
  // render, so listing `dirtyClose` here would make this wrapper unstable
  // and cause consumers' reset-on-open effects (which list captureBaseline
  // as a dep) to re-fire every render, looping through reset() → re-render.
  const { captureBaseline: dirtyCloseCaptureBaseline } = dirtyClose;
  const captureBaseline = useCallback(
    (snapshot?: string) => {
      markFormReset();
      dirtyCloseCaptureBaseline(snapshot);
    },
    [markFormReset, dirtyCloseCaptureBaseline],
  );

  return {
    loadDraft,
    saveDraft,
    clearDraft,
    captureBaseline,
    requestClose: dirtyClose.requestClose,
    showConfirm: dirtyClose.showConfirm,
    cancelConfirm: dirtyClose.cancelConfirm,
    forceClose: dirtyClose.forceClose,
  };
}
