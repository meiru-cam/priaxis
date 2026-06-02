import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as emitMod from '../../lib/telemetry/emit';
import type { TelemetryEntityRef } from '../../lib/telemetry/types';
import { usePlannerStore } from '../../stores/planner-store';

// Suppress persist middleware storage noise in tests
vi.mock('../../lib/storage', () => ({
  createStorageAdapter: () => ({
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {},
  }),
}));

// Suppress UI store dependency used inside planner-store actions
vi.mock('../../stores/ui-store', () => ({
  useUIStore: {
    getState: () => ({
      language: 'en',
      setAIIntent: vi.fn(),
      setActiveTab: vi.fn(),
    }),
  },
}));

describe('planner-store → telemetry mirror', () => {
  let emitSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    // Reset store to initial state between tests
    usePlannerStore.setState(usePlannerStore.getInitialState?.() ?? {
      monitoring: { isActive: false, lastCheckTime: null, status: 'idle' },
      healthMetrics: {
        timeSinceLastCompletion: 0,
        todayCompletionRate: 100,
        todayCompletedCount: 0,
        todayTotalCount: 0,
        weightedCompletionRate: 100,
        overFocusScore: 0,
        overFocusSeason: null,
        neglectedSeasons: [],
        overdueTasksCount: 0,
        overdueQuestsCount: 0,
        overdueChaptersCount: 0,
        inconsistentDeadlinesCount: 0,
        deadlinePostponeMap: {},
        atRiskQuests: [],
        weeklyTrend: 'stable',
        energyPattern: 'medium',
        overallStatus: 'green',
        statusReasons: [],
        lastUpdated: new Date().toISOString(),
      },
      designHealth: {
        staleDraftCount: 0,
        entitiesMissingBreakdownCount: 0,
        entitiesMissingDeadlineCount: 0,
        entitiesWithWeakDefinitionCount: 0,
        entitiesWithMisalignedTimeboxCount: 0,
        recentAIDesignFailures: 0,
        needsReviewItems: 0,
        overallStatus: 'green',
        statusReasons: [],
        lastUpdated: new Date().toISOString(),
      },
      monitorObservations: [],
      monitorInsights: [],
      resolvedMonitorInsights: [],
      monitorRecommendations: [],
      eventStream: [],
      triggers: [],
      currentIntervention: null,
      interventionHistory: [],
      conversation: {
        isOpen: false,
        style: 'nudge',
        source: 'user',
        messages: [],
        context: null,
      },
      reflections: [],
      summaries: [],
      deadlinePostponeMap: {},
    });

    emitSpy = vi.spyOn(emitMod, 'emitEntityEvent').mockReturnValue(undefined);
  });

  it('mirrors a system.monitor_tick event into telemetry with actor "system"', () => {
    usePlannerStore.getState().addEvent(
      'system.monitor_tick',
      { type: 'system', id: 'monitor', name: 'Monitor' },
      { action: 'tick' }
    );

    expect(emitSpy).toHaveBeenCalledWith(
      'system',
      expect.objectContaining({ type: 'system' }),
      expect.any(String),
      expect.objectContaining({
        meta: expect.objectContaining({ plannerType: 'system.monitor_tick' }),
      })
    );
  });

  it('mirrors a system.status_changed event into telemetry with meta.plannerType', () => {
    usePlannerStore.getState().addEvent(
      'system.status_changed',
      { type: 'system', id: 'health', name: 'Health' },
      { from: 'green', to: 'yellow', reasons: [] }
    );

    expect(emitSpy).toHaveBeenCalledWith(
      'system',
      expect.objectContaining({ type: 'system', id: 'health' }),
      'created',
      expect.objectContaining({
        meta: expect.objectContaining({ plannerType: 'system.status_changed' }),
      })
    );
  });

  it('does NOT mirror domain events (slices already emit those directly)', () => {
    // task/quest/season/habit/reward/review events are emitted directly by the
    // store slices as actor:'user'. The planner mirror must skip them to avoid
    // double-logging the same logical action with a conflicting actor.
    usePlannerStore.getState().addEvent(
      'task.completed',
      { type: 'task', id: 't1', name: 'My Task' },
      { satisfactionScore: 4 }
    );

    const mirroredTheDomainEvent = emitSpy.mock.calls.some((call: unknown[]) => {
      const entity = call[1] as TelemetryEntityRef | undefined;
      const extra = call[3] as { meta?: { plannerType?: string } } | undefined;
      return entity?.type === 'task' || extra?.meta?.plannerType === 'task.completed';
    });
    expect(mirroredTheDomainEvent).toBe(false);
  });

  it('maps the action suffix for mirrored system events', () => {
    usePlannerStore.getState().addEvent(
      'intervention.resolved',
      { type: 'system', id: 'intervention', name: 'Intervention' },
      { resolution: 'done' }
    );

    expect(emitSpy).toHaveBeenCalledWith(
      'system',
      expect.objectContaining({ type: 'system', id: 'intervention' }),
      expect.any(String),
      expect.objectContaining({
        meta: expect.objectContaining({ plannerType: 'intervention.resolved' }),
      })
    );
  });

  it('still pushes the planner event to eventStream (existing behavior unchanged)', () => {
    usePlannerStore.getState().addEvent(
      'system.monitor_tick',
      { type: 'system', id: 'monitor', name: 'Monitor' },
      { action: 'tick' }
    );

    const stream = usePlannerStore.getState().eventStream;
    expect(stream.length).toBeGreaterThan(0);
    expect(stream[0].type).toBe('system.monitor_tick');
  });

  it('does not throw even if emitEntityEvent throws (try/catch protection)', () => {
    emitSpy.mockImplementation(() => { throw new Error('emit failure'); });

    expect(() =>
      usePlannerStore.getState().addEvent(
        'system.monitor_tick',
        { type: 'system', id: 'monitor', name: 'Monitor' },
        { action: 'tick' }
      )
    ).not.toThrow();

    // eventStream should still be updated despite emit failure
    const stream = usePlannerStore.getState().eventStream;
    expect(stream.length).toBeGreaterThan(0);
  });
});
