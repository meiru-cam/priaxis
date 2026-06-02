/**
 * useReviewDraftListener — Listens for new AI review drafts via SSE
 * and triggers browser notifications when a draft arrives.
 */

import { useEffect, useRef, useState } from 'react';
import { useJournalStore } from '../stores';
import { BRIDGE_URL, bridgeHeaders } from '../lib/bridge';
import { subscribeBridgeSSE } from '../lib/bridge-sse';
import { sendBrowserNotification } from '../lib/notification-service';

interface DraftNotification {
  draftId: string;
  type: 'daily' | 'weekly';
  date: string;
}

export function useReviewDraftListener(onDraftReady?: (notification: DraftNotification) => void) {
  const [pendingDraft, setPendingDraft] = useState<DraftNotification | null>(null);

  // Keep the latest callback in a ref so the subscription effect can run once
  // and still call the freshest handler — no SSE teardown on callback identity
  // change.
  const onDraftReadyRef = useRef(onDraftReady);
  useEffect(() => {
    onDraftReadyRef.current = onDraftReady;
  }, [onDraftReady]);

  useEffect(() => {
    async function handleDraftEvent(draftId: string, draftType: string, date: string) {
      try {
        const res = await fetch(`${BRIDGE_URL}/api/game/review-drafts/${draftId}`, {
          headers: bridgeHeaders(),
        });
        if (!res.ok) return;
        const draft = await res.json();

        useJournalStore.getState().addReviewDraft(draft);

        const notification: DraftNotification = { draftId, type: draftType as 'daily' | 'weekly', date };
        setPendingDraft(notification);

        const title = draftType === 'daily' ? 'Daily Review Ready' : 'Weekly Review Ready';
        const body = draftType === 'daily'
          ? 'Your AI-generated daily review is ready for you to review and edit.'
          : 'Your AI-generated weekly review is ready for you to review and edit.';

        sendBrowserNotification(title, body, () => {
          onDraftReadyRef.current?.(notification);
        });
      } catch {
        // Ignore errors
      }
    }

    const unsubscribe = subscribeBridgeSSE((msg) => {
      if (
        msg.type === 'state-patch' &&
        msg.patch &&
        typeof msg.patch === 'object' &&
        (msg.patch as { type?: string }).type === 'review-draft.created'
      ) {
        const patch = msg.patch as { id: string; draftType: string; date: string };
        handleDraftEvent(patch.id, patch.draftType, patch.date);
      }
    });

    // Check for pending drafts on mount (app opened after agent ran).
    // Delay slightly so the bridge has time to receive game state from the app.
    const pollTimer = setTimeout(async () => {
      try {
        const res = await fetch(`${BRIDGE_URL}/api/game/review-drafts?status=pending`, {
          headers: bridgeHeaders(),
        });
        if (!res.ok) return;
        const drafts = await res.json();
        if (drafts.length > 0) {
          const latest = drafts[0];
          useJournalStore.getState().addReviewDraft(latest);
          const notification: DraftNotification = {
            draftId: latest.id,
            type: latest.type,
            date: latest.date,
          };
          setPendingDraft(notification);

          sendBrowserNotification(
            latest.type === 'daily' ? 'Daily Review Ready' : 'Weekly Review Ready',
            'You have an unreviewed AI-generated review draft.',
            () => onDraftReadyRef.current?.(notification),
          );
        }
      } catch {
        // Bridge may not be running
      }
    }, 5000);

    return () => {
      unsubscribe();
      clearTimeout(pollTimer);
    };
  }, []);

  return { pendingDraft, clearPending: () => setPendingDraft(null) };
}
