/**
 * State Exporter
 * Periodically pushes app state to the MCP bridge so external tools
 * (Claude Code /life-check command, cron jobs) can access it.
 */

import { useGameStore } from '../stores/game-store';
import { selectTasks, selectQuests, selectActiveSeasons, selectSeasonHistory, selectCategories, selectBeliefSystem, selectLoreProfile } from '../stores/selectors';
import { usePlannerStore } from '../stores/planner-store';
import { useUIStore } from '../stores/ui-store';
import { BRIDGE_URL, bridgeHeaders } from '../lib/bridge';
const PUSH_INTERVAL = 5 * 60 * 1000; // 5 minutes
const PUSH_DEBOUNCE = 30 * 1000; // 30 seconds after state change

let intervalId: ReturnType<typeof setInterval> | null = null;
let debounceId: ReturnType<typeof setTimeout> | null = null;
let unsubGame: (() => void) | null = null;
let unsubPlanner: (() => void) | null = null;

function buildStateSnapshot() {
  const game = useGameStore.getState();
  const planner = usePlannerStore.getState();
  const ui = useUIStore.getState();

  return {
    exportedAt: new Date().toISOString(),
    ui: {
      language: ui.language,
    },
    game: {
      activeSeasons: selectActiveSeasons(game),
      mainQuests: selectQuests(game),
      customTasks: selectTasks(game).filter(t => !t.completed).slice(0, 50), // Only active tasks
      beliefSystem: selectBeliefSystem(game),
      loreProfile: selectLoreProfile(game),
      categories: selectCategories(game),
      seasonHistory: selectSeasonHistory(game).slice(0, 10), // Recent history only
    },
    planner: {
      healthMetrics: planner.healthMetrics,
      designHealth: planner.designHealth,
      monitorObservations: planner.monitorObservations,
      monitorRecommendations: planner.monitorRecommendations.filter(r => r.status === 'active'),
      eventStream: planner.eventStream.slice(0, 100), // Last 100 events
      currentIntervention: planner.currentIntervention,
      monitoring: planner.monitoring,
    },
  };
}

async function pushState() {
  try {
    const snapshot = buildStateSnapshot();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    await fetch(`${BRIDGE_URL}/api/state/push`, {
      method: 'POST',
      headers: bridgeHeaders(),
      body: JSON.stringify(snapshot),
      signal: controller.signal,
    });
    clearTimeout(timeout);
  } catch {
    // Bridge not running — silently ignore
  }
}

function scheduleDebouncedPush() {
  if (debounceId) clearTimeout(debounceId);
  debounceId = setTimeout(() => {
    debounceId = null;
    void pushState();
  }, PUSH_DEBOUNCE);
}

export function startStateExporter() {
  if (intervalId) return; // Already running

  // Push immediately on start
  void pushState();

  // Push on interval
  intervalId = setInterval(() => void pushState(), PUSH_INTERVAL);

  // Push on meaningful state changes (debounced)
  unsubGame = useGameStore.subscribe((state, prev) => {
    if (
      selectActiveSeasons(state) !== selectActiveSeasons(prev) ||
      selectQuests(state) !== selectQuests(prev)
    ) {
      scheduleDebouncedPush();
    }
  });

  unsubPlanner = usePlannerStore.subscribe((state, prev) => {
    if (state.healthMetrics.overallStatus !== prev.healthMetrics.overallStatus) {
      scheduleDebouncedPush();
    }
  });
}

export function stopStateExporter() {
  if (intervalId) { clearInterval(intervalId); intervalId = null; }
  if (debounceId) { clearTimeout(debounceId); debounceId = null; }
  if (unsubGame) { unsubGame(); unsubGame = null; }
  if (unsubPlanner) { unsubPlanner(); unsubPlanner = null; }
}
