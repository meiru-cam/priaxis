/**
 * useBridgeSync — Pushes Zustand game state to the MCP bridge server
 * whenever it changes, enabling the CLI / AI agents to read live data.
 *
 * Debounced to avoid flooding the bridge on rapid updates.
 */

import { useEffect, useRef } from 'react';
import { useGameStore, useJournalStore, useKGStore } from '../stores';
import { reviewToDailyEntry } from '../stores/journal-store';
import { BRIDGE_URL, bridgeHeaders } from '../lib/bridge';
import { flushTelemetryBuffer } from '../lib/telemetry/record-event';
import {
  shouldSuppressBridgePush,
  recordKnownGameVersion,
  recordKnownKGVersion,
} from './bridge-sync-coordinator';

const SYNC_DEBOUNCE_MS = 2000;

async function pushStateToBridge(state: Record<string, unknown>) {
  try {
    const res = await fetch(`${BRIDGE_URL}/api/game/state`, {
      method: 'POST',
      headers: bridgeHeaders(),
      body: JSON.stringify(state),
    });
    if (res.ok) {
      const body = await res.json().catch(() => null);
      if (body && typeof body.version === 'number') recordKnownGameVersion(body.version);
    }
  } catch {
    // Bridge may not be running — silently ignore.
  }
}

async function pushKGStateToBridge(state: Record<string, unknown>) {
  try {
    const res = await fetch(`${BRIDGE_URL}/api/kg/state`, {
      method: 'POST',
      headers: bridgeHeaders(),
      body: JSON.stringify(state),
    });
    if (res.ok) {
      const body = await res.json().catch(() => null);
      if (body && typeof body.version === 'number') recordKnownKGVersion(body.version);
    }
  } catch {
    // Bridge may not be running — silently ignore.
  }
}

function extractData(storeState: Record<string, unknown>): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(storeState)) {
    if (typeof value !== 'function') {
      data[key] = value;
    }
  }
  return data;
}

function getMergedState(): Record<string, unknown> {
  const gameData = extractData(useGameStore.getState() as unknown as Record<string, unknown>);
  const journalState = useJournalStore.getState();
  return {
    // gameData is the nested AppState (entities/recurring/rewards/execution/…);
    // the bridge reads it at those nested paths. weeklyReviews and
    // dailySuccessJournal stay top-level because they come from the journal
    // store, not the game store. dailySuccessJournal is projected back through
    // reviewToDailyEntry so it keeps the legacy `.date` shape the bridge filters on.
    ...gameData,
    weeklyReviews: journalState.legacyWeeklyReviews,
    dailySuccessJournal: journalState.reviews.day.map(reviewToDailyEntry),
  };
}

export function useBridgeSync() {
  const gameTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const kgTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // Push current state immediately on mount.
    pushStateToBridge(getMergedState());
    pushKGStateToBridge(extractData(useKGStore.getState() as unknown as Record<string, unknown>));
    void flushTelemetryBuffer();

    const scheduleGamePush = () => {
      // Skip pushes triggered by an inbound bridge patch we just applied —
      // otherwise the local subscribe → push → bridge version bump → SSE
      // → loadFromJSON cycle keeps echoing forever.
      if (shouldSuppressBridgePush()) return;
      if (gameTimerRef.current) clearTimeout(gameTimerRef.current);
      gameTimerRef.current = setTimeout(() => {
        pushStateToBridge(getMergedState());
      }, SYNC_DEBOUNCE_MS);
    };

    const scheduleKGPush = () => {
      if (shouldSuppressBridgePush()) return;
      if (kgTimerRef.current) clearTimeout(kgTimerRef.current);
      kgTimerRef.current = setTimeout(() => {
        pushKGStateToBridge(extractData(useKGStore.getState() as unknown as Record<string, unknown>));
      }, SYNC_DEBOUNCE_MS);
    };

    const unsubGame = useGameStore.subscribe(() => {
      scheduleGamePush();
    });

    const unsubJournal = useJournalStore.subscribe(() => {
      scheduleGamePush();
    });

    const unsubKG = useKGStore.subscribe(() => {
      scheduleKGPush();
    });

    return () => {
      unsubGame();
      unsubJournal();
      unsubKG();
      if (gameTimerRef.current) clearTimeout(gameTimerRef.current);
      if (kgTimerRef.current) clearTimeout(kgTimerRef.current);
    };
  }, []);
}
