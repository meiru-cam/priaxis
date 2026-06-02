/**
 * useDirtyClose — guard a modal's close action against unsaved changes.
 *
 * Owns: baseline-snapshot state, dirty detection, confirm-dialog flag,
 * and the request/cancel/force handlers. The modal stays in charge of
 * what the confirm dialog looks like (a ConfirmModal for 2-action flows,
 * a custom Modal for 3-action flows) and what discard means (e.g.
 * clearing a localStorage draft).
 *
 * Capture is explicit via `captureBaseline` rather than auto-on-open,
 * because callers typically need to capture *after* loading drafts from
 * storage — auto-capture would race that load.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

export interface UseDirtyCloseOptions {
  /** Returns the current serialized form state. Called at close-time. */
  getSnapshot: () => string;
  /** Called when the user confirms close, or when there are no changes. */
  onForceClose: () => void;
}

export interface UseDirtyCloseReturn {
  /** Whether the confirm dialog should be visible. */
  showConfirm: boolean;
  /**
   * Capture the baseline against which dirtiness is measured.
   * Pass an explicit string when the form's reset is async; otherwise
   * the hook will read from `getSnapshot`.
   */
  captureBaseline: (snapshot?: string) => void;
  /** Wire to `<Modal onClose={requestClose}>`. */
  requestClose: () => void;
  /** "Continue editing" — close confirm, leave parent open. */
  cancelConfirm: () => void;
  /** "Discard" / "Save & close" — both close the parent. Calls `onForceClose`. */
  forceClose: () => void;
}

export function useDirtyClose(options: UseDirtyCloseOptions): UseDirtyCloseReturn {
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });

  const [baseline, setBaseline] = useState('');
  const [showConfirm, setShowConfirm] = useState(false);

  const captureBaseline = useCallback((snapshot?: string) => {
    setBaseline(snapshot ?? optionsRef.current.getSnapshot());
    setShowConfirm(false);
  }, []);

  const requestClose = useCallback(() => {
    const current = optionsRef.current.getSnapshot();
    if (baseline && current !== baseline) {
      setShowConfirm(true);
      return;
    }
    optionsRef.current.onForceClose();
  }, [baseline]);

  const cancelConfirm = useCallback(() => {
    setShowConfirm(false);
  }, []);

  const forceClose = useCallback(() => {
    setShowConfirm(false);
    optionsRef.current.onForceClose();
  }, []);

  return {
    showConfirm,
    captureBaseline,
    requestClose,
    cancelConfirm,
    forceClose,
  };
}
