/**
 * useBridgePatchListener — Listens for state-patch SSE events from the bridge.
 * When the CLI creates/updates/deletes entities, this reloads the full state
 * from the bridge so the UI stays in sync.
 *
 * Guardrails (added after a stale-bridge incident wiped fresh local pomos):
 * - We track the highest version we've SEEN or PUSHED (shared via
 *   bridge-sync-coordinator). Any state-patch whose version isn't strictly
 *   higher is ignored — so a stale bridge snapshot, or the SSE echo of our
 *   own initial push, can't clobber fresher local state.
 * - We also ignore patches received during a brief settle window after mount,
 *   which is when the initial useBridgeSync push and its echo are racing.
 */

import { useEffect, useRef } from 'react';
import { useGameStore, useKGStore } from '../stores';
import { selectQuests, selectActiveSeasons } from '../stores/selectors';
import { BRIDGE_URL, bridgeHeaders } from '../lib/bridge';
import { subscribeBridgeSSE } from '../lib/bridge-sse';
import {
  markBridgeApply,
  recordKnownGameVersion,
  recordKnownKGVersion,
  getKnownGameVersion,
  getKnownKGVersion,
} from './bridge-sync-coordinator';

const MOUNT_SETTLE_MS = 3000;

export function useBridgePatchListener() {
  const lastGameVersion = useRef(0);
  const lastKGVersion = useRef(0);

  useEffect(() => {
    const mountTime = Date.now();

    return subscribeBridgeSSE(async (msg) => {
      // Settle window: the initial useBridgeSync push + its echoed state-patch
      // race here. Ignoring the first few seconds of patches lets local state
      // win without contention. CLI-initiated updates this early in the page
      // life are vanishingly rare.
      if (Date.now() - mountTime < MOUNT_SETTLE_MS) return;
      const headers = bridgeHeaders();

      if (
        msg.type === 'state-patch' &&
        typeof msg.version === 'number' &&
        msg.version > lastGameVersion.current &&
        msg.version > getKnownGameVersion()
      ) {
        try {
          const res = await fetch(`${BRIDGE_URL}/api/game/state`, { headers });
          if (!res.ok) return;
          const { version, state } = await res.json();
          if (version > lastGameVersion.current && version > getKnownGameVersion()) {
            // Snapshot status of existing entities BEFORE loading new state so we can
            // detect active→completed transitions caused by CLI/MCP updates (which
            // bypass the Zustand actions and therefore miss reward-sticker/title/XP hooks).
            const before = useGameStore.getState();
            const prevQuestStatus = new Map(selectQuests(before).map((q) => [q.id, q.status]));
            const prevSeasonStatus = new Map(selectActiveSeasons(before).map((s) => [s.id, s.status]));

            lastGameVersion.current = version;
            recordKnownGameVersion(version);
            markBridgeApply();
            useGameStore.getState().loadFromJSON(state);

            // loadFromJSON already runs triggerDailyRewardCheck.
            const after = useGameStore.getState();
            for (const q of selectQuests(after)) {
              if (
                q.status === 'completed' &&
                prevQuestStatus.has(q.id) &&
                prevQuestStatus.get(q.id) !== 'completed'
              ) {
                after.fireQuestCompletionEffects(q.id);
              }
            }
            for (const s of selectActiveSeasons(after)) {
              if (
                s.status === 'completed' &&
                prevSeasonStatus.has(s.id) &&
                prevSeasonStatus.get(s.id) !== 'completed'
              ) {
                after.fireSeasonCompletionEffects(s.id);
              }
            }
          }
        } catch {
          // Ignore fetch errors.
        }
      }

      if (
        msg.type === 'kg-state-patch' &&
        typeof msg.version === 'number' &&
        msg.version > lastKGVersion.current &&
        msg.version > getKnownKGVersion()
      ) {
        try {
          const res = await fetch(`${BRIDGE_URL}/api/kg/state`, { headers });
          if (!res.ok) return;
          const { version, state } = await res.json();
          if (version > lastKGVersion.current && version > getKnownKGVersion()) {
            lastKGVersion.current = version;
            recordKnownKGVersion(version);
            markBridgeApply();
            useKGStore.getState().loadFromJSON(state);
          }
        } catch {
          // Ignore fetch errors.
        }
      }
    });
  }, []);
}
