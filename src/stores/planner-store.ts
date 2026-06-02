/**
 * Proactive Planner Store
 * 智能规划系统的状态管理
 */

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { createStorageAdapter } from '../lib/storage';
import { useUIStore } from './ui-store';
import { emitEntityEvent } from '../lib/telemetry/emit';
import type { TelemetryAction, TelemetryEntityRef } from '../lib/telemetry/types';
import type {
  PlannerState,
  PlannerEvent,
  PlannerEventType,
  HealthMetrics,
  DesignHealthMetrics,
  Intervention,
  InterventionTriggerType,
  ConversationMessage,
  ConversationContext,
  TaskReflection,
  PeriodSummary,
  MonitorObservation,
  MonitorInsight,
  MonitorRecommendation,
} from '../types/planner';
import { DEFAULT_TRIGGERS, resolveLocalizedText } from '../config/intervention-triggers';
import { createPrefixedId } from '../lib/id';

// ==================== 初始状态 ====================

const initialHealthMetrics: HealthMetrics = {
  timeSinceLastCompletion: 0,
  todayCompletionRate: 100,
  todayCompletedCount: 0,
  todayTotalCount: 0,
  weightedCompletionRate: 100, // 一二三方法加权完成率
  overFocusScore: 0,
  overFocusSeason: null,
  neglectedSeasons: [],
  overdueTasksCount: 0,
  overdueQuestsCount: 0, // 逾期副本数量
  overdueChaptersCount: 0, // 逾期章节数量
  inconsistentDeadlinesCount: 0, // DDL 不一致数量
  deadlinePostponeMap: {},
  atRiskQuests: [],
  weeklyTrend: 'stable',
  energyPattern: 'medium',
  overallStatus: 'green',
  statusReasons: [],
  lastUpdated: new Date().toISOString(),
};

const initialDesignHealth: DesignHealthMetrics = {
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
};

const initialState: PlannerState = {
  monitoring: {
    isActive: false,
    lastCheckTime: null,
    status: 'idle',
  },
  healthMetrics: initialHealthMetrics,
  designHealth: initialDesignHealth,
  monitorObservations: [],
  monitorInsights: [],
  resolvedMonitorInsights: [],
  monitorRecommendations: [],
  eventStream: [],
  triggers: DEFAULT_TRIGGERS,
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
};

const DEFAULT_CONVERSATION_CONTEXT: ConversationContext['userProfile'] = {
  recentPatterns: [],
  preferredStyle: 'gentle',
  knownBlockers: [],
};

const STATE_KEYS: Array<keyof PlannerState> = [
  'monitoring',
  'healthMetrics',
  'designHealth',
  'monitorObservations',
  'monitorInsights',
  'resolvedMonitorInsights',
  'monitorRecommendations',
  'eventStream',
  'triggers',
  'currentIntervention',
  'interventionHistory',
  'conversation',
  'reflections',
  'summaries',
  'deadlinePostponeMap',
];

function pickPlannerState(state: PlannerState & PlannerActions): Partial<PlannerState> {
  const data: Partial<PlannerState> = {};
  for (const key of STATE_KEYS) {
    (data as Record<string, unknown>)[key] = state[key];
  }
  return data;
}

function buildInterventionContext(
  triggerType: InterventionTriggerType,
  healthMetrics: HealthMetrics,
  recommendationIds: string[] = []
): ConversationContext {
  return {
    trigger: { type: triggerType, metrics: healthMetrics },
    relatedTaskIds: [],
    relatedQuestIds: [],
    monitorInsightIds: recommendationIds,
    userProfile: DEFAULT_CONVERSATION_CONTEXT,
  };
}

function openInterventionAssistant(params: {
  level: 'nudge' | 'strategy';
  triggerType: InterventionTriggerType;
  healthMetrics: HealthMetrics;
  message: string;
  strategyPrompt?: string;
}) {
  const isZh = useUIStore.getState().language === 'zh';
  const prompt = params.level === 'strategy' && params.strategyPrompt
    ? `${params.message}\n\n${params.strategyPrompt}`
    : `${params.message}\n\n${isZh ? '请基于当前干预信号，先给我一个最小下一步，再视情况继续问我。' : 'Based on this intervention signal, give me the smallest useful next step first, then ask follow-up questions only if needed.'}`;

  useUIStore.getState().setAIIntent({
    source: 'intervention',
    mode: 'chat',
    style: params.level,
    goal: 'focus_recovery',
    initialPrompt: prompt,
    autoRun: true,
  });
  useUIStore.getState().setActiveTab('ai');
}

function normalizeTriggerLevel(level: 'popup' | 'nudge' | 'strategy' | 'friend' | 'coach'): 'popup' | 'nudge' | 'strategy' {
  if (level === 'friend') return 'nudge';
  if (level === 'coach') return 'strategy';
  return level;
}

function normalizeConversationRole(role: 'user' | 'assistant' | 'friend' | 'coach' | 'system' | undefined): 'user' | 'assistant' | 'system' {
  if (role === 'friend' || role === 'coach') return 'assistant';
  return role === 'user' || role === 'system' ? role : 'assistant';
}

// ==================== Store Actions ====================

interface PlannerActions {
  // 监测控制
  startMonitoring: () => void;
  stopMonitoring: () => void;
  updateMonitoringStatus: (status: PlannerState['monitoring']['status']) => void;

  // 健康指标
  updateHealthMetrics: (metrics: Partial<HealthMetrics>) => void;
  updateDesignHealth: (metrics: Partial<DesignHealthMetrics>) => void;
  setOverallStatus: (status: 'green' | 'yellow' | 'red', reasons: string[]) => void;
  setMonitorObservations: (observations: MonitorObservation[]) => void;
  setMonitorInsights: (insights: MonitorInsight[]) => void;
  setMonitorRecommendations: (recommendations: MonitorRecommendation[]) => void;
  resolveMonitorInsight: (insightId: string) => void;
  snoozeMonitorRecommendation: (recommendationId: string, hours?: number) => void;
  markRecommendationPrompted: (recommendationId: string, promptedAt?: string) => void;
  resolveMonitorRecommendation: (recommendationId: string) => void;
  dismissMonitorRecommendation: (recommendationId: string) => void;

  // 事件系统
  addEvent: (
    type: PlannerEventType,
    entity: PlannerEvent['entity'],
    payload: Record<string, unknown>,
    metadata?: Partial<PlannerEvent['metadata']>
  ) => string; // returns event ID
  getRecentEvents: (count?: number) => PlannerEvent[];
  getEventsByType: (type: PlannerEventType) => PlannerEvent[];
  getEventsByEntity: (entityType: string, entityId: string) => PlannerEvent[];

  // 干预系统
  triggerIntervention: (triggerId: string, triggerType: InterventionTriggerType) => void;
  acknowledgeIntervention: () => void;
  escalateIntervention: () => void;
  resolveIntervention: (resolution: Intervention['resolution']) => void;
  dismissIntervention: () => void;
  updateTriggerCooldown: (triggerId: string) => void;

  // 对话系统
  openConversation: (
    style: PlannerState['conversation']['style'],
    context?: ConversationContext,
    source?: PlannerState['conversation']['source']
  ) => void;
  closeConversation: () => void;
  addMessage: (message: Omit<ConversationMessage, 'id' | 'timestamp'>) => void;
  confirmAction: (messageId: string, actionId: string, params: Record<string, unknown>) => void;

  // 复盘系统
  addReflection: (reflection: TaskReflection) => void;
  addSummary: (summary: PeriodSummary) => void;
  updateSummary: (id: string, updates: Partial<PeriodSummary>) => void;
  getSummariesByType: (type: PeriodSummary['type']) => PeriodSummary[];
  getSummaryById: (id: string) => PeriodSummary | undefined;

  // DDL 追踪
  recordDeadlinePostpone: (taskId: string) => number; // returns new count
  clearDeadlinePostpone: (taskId: string) => void;

  // 数据管理
  exportPlannerData: () => string;
  resetPlannerData: () => void;
}

// ==================== Store Implementation ====================

export const usePlannerStore = create<PlannerState & PlannerActions>()(
  persist(
    (set, get) => ({
      ...initialState,

      // ========== 监测控制 ==========

      startMonitoring: () => {
        set({
          monitoring: {
            ...get().monitoring,
            isActive: true,
            status: 'watching',
          },
        });
        get().addEvent('system.monitor_tick', { type: 'system', id: 'monitor', name: 'Monitor' }, { action: 'start' });
      },

      stopMonitoring: () => {
        set({
          monitoring: {
            ...get().monitoring,
            isActive: false,
            status: 'idle',
          },
        });
      },

      updateMonitoringStatus: (status) => {
        const prev = get().monitoring.status;
        if (prev !== status) {
          set({
            monitoring: {
              ...get().monitoring,
              status,
              lastCheckTime: new Date().toISOString(),
            },
          });
          get().addEvent('system.status_changed', { type: 'system', id: 'monitor' }, { from: prev, to: status });
        }
      },

      // ========== 健康指标 ==========

      updateHealthMetrics: (metrics) => {
        set({
          healthMetrics: {
            ...get().healthMetrics,
            ...metrics,
            lastUpdated: new Date().toISOString(),
          },
        });
      },

      updateDesignHealth: (metrics) => {
        set({
          designHealth: {
            ...get().designHealth,
            ...metrics,
            lastUpdated: new Date().toISOString(),
          },
        });
      },

      setOverallStatus: (status, reasons) => {
        const prev = get().healthMetrics.overallStatus;
        set({
          healthMetrics: {
            ...get().healthMetrics,
            overallStatus: status,
            statusReasons: reasons,
            lastUpdated: new Date().toISOString(),
          },
        });

        // 更新监测状态
        if (status === 'red') {
          get().updateMonitoringStatus('alert');
        } else if (status === 'yellow') {
          get().updateMonitoringStatus('watching');
        }

        // 记录状态变化事件
        if (prev !== status) {
          get().addEvent('system.status_changed', { type: 'system', id: 'health' }, { from: prev, to: status, reasons }, { importance: status === 'red' ? 'critical' : 'medium' });
        }
      },

      setMonitorObservations: (observations) => {
        set({
          monitorObservations: observations,
          monitorInsights: observations,
        });
      },

      setMonitorInsights: (insights) => {
        set({
          monitorObservations: insights,
          monitorInsights: insights,
        });
      },

      setMonitorRecommendations: (recommendations) => {
        set({
          monitorRecommendations: recommendations,
        });
      },

      resolveMonitorInsight: (insightId) => {
        set((state) => {
          const target = state.monitorObservations.find((item) => item.id === insightId);
          if (!target) return state;
          const resolved = {
            ...target,
            resolvedAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          return {
            monitorObservations: state.monitorObservations.filter((item) => item.id !== insightId),
            monitorInsights: state.monitorInsights.filter((item) => item.id !== insightId),
            resolvedMonitorInsights: [resolved, ...state.resolvedMonitorInsights].slice(0, 100),
          };
        });
      },

      snoozeMonitorRecommendation: (recommendationId, hours = 24) => {
        const snoozedUntil = new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
        set((state) => ({
          monitorRecommendations: state.monitorRecommendations.map((item) =>
            item.id === recommendationId
              ? {
                  ...item,
                  status: 'snoozed',
                  updatedAt: new Date().toISOString(),
                  autoOpenEligible: false,
                  snoozedUntil,
                }
              : item
          ),
        }));
      },

      markRecommendationPrompted: (recommendationId, promptedAt = new Date().toISOString()) => {
        set((state) => ({
          monitorRecommendations: state.monitorRecommendations.map((item) =>
            item.id === recommendationId
              ? {
                  ...item,
                  updatedAt: promptedAt,
                  lastPromptedAt: promptedAt,
                  autoOpenEligible: false,
                }
              : item
          ),
        }));
      },

      resolveMonitorRecommendation: (recommendationId) => {
        const now = new Date().toISOString();
        set((state) => ({
          monitorRecommendations: state.monitorRecommendations.map((item) =>
            item.id === recommendationId
              ? {
                  ...item,
                  status: 'resolved',
                  updatedAt: now,
                  resolvedAt: now,
                  autoOpenEligible: false,
                  snoozedUntil: undefined,
                }
              : item
          ),
        }));
      },

      dismissMonitorRecommendation: (recommendationId) => {
        const now = new Date().toISOString();
        set((state) => ({
          monitorRecommendations: state.monitorRecommendations.map((item) =>
            item.id === recommendationId
              ? {
                  ...item,
                  status: 'dismissed',
                  updatedAt: now,
                  dismissedAt: now,
                  autoOpenEligible: false,
                  snoozedUntil: undefined,
                }
              : item
          ),
        }));
      },

      // ========== 事件系统 ==========

      addEvent: (type, entity, payload, metadata = {}) => {
        const id = createPrefixedId('evt', 9);
        const event: PlannerEvent = {
          id,
          type,
          timestamp: new Date().toISOString(),
          entity,
          payload,
          metadata: {
            source: metadata.source || 'system',
            importance: metadata.importance || 'low',
            causedBy: metadata.causedBy,
            relatedEvents: metadata.relatedEvents,
          },
        };

        const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
        set((state) => ({
          eventStream: [event, ...state.eventStream].slice(0, 1000).map((e) => {
            // Strip payload from events older than 30 days to save storage
            if (new Date(e.timestamp).getTime() < thirtyDaysAgo && e.payload && Object.keys(e.payload).length > 0) {
              return { ...e, payload: {} };
            }
            return e;
          }),
        }));

        // Mirror ONLY planner-native (system) events into the canonical corpus.
        // Domain events (task/quest/season/habit/reward/review) are already emitted
        // directly by the store slices as actor:'user'; mirroring them here would
        // double-log the same logical action with a conflicting actor. Best-effort.
        const DOMAIN_ENTITY_TYPES = new Set(['task', 'quest', 'season', 'habit', 'reward', 'review']);
        if (!DOMAIN_ENTITY_TYPES.has(entity.type)) {
          try {
            const suffix = type.includes('.') ? type.split('.').pop()! : type;
            const knownActions: Record<string, TelemetryAction> = {
              completed: 'completed',
              created: 'created',
              started: 'started',
              updated: 'updated',
              deleted: 'deleted',
              paused: 'paused',
              resumed: 'resumed',
              archived: 'archived',
            };
            const action: TelemetryAction = knownActions[suffix] ?? 'created';

            const telemetryEntity: TelemetryEntityRef = {
              type: 'system',
              id: entity.id,
              name: entity.name ?? type,
            };

            emitEntityEvent('system', telemetryEntity, action, {
              meta: { plannerType: type, payload },
            });
          } catch {
            // intentionally empty — never break planner UI
          }
        }

        return id;
      },

      getRecentEvents: (count = 50) => {
        return get().eventStream.slice(0, count);
      },

      getEventsByType: (type) => {
        return get().eventStream.filter((e) => e.type === type);
      },

      getEventsByEntity: (entityType, entityId) => {
        return get().eventStream.filter(
          (e) => e.entity.type === entityType && e.entity.id === entityId
        );
      },

      // ========== 干预系统 ==========

      triggerIntervention: (triggerId, triggerType) => {
        const trigger = get().triggers.find((t) => t.id === triggerId);
        if (!trigger) return;

        const level = normalizeTriggerLevel(trigger.response.level);
        const language = useUIStore.getState().language;
        const message = resolveLocalizedText(trigger.response.message, language);
        const strategyPrompt = resolveLocalizedText(trigger.response.strategyPrompt, language);
        const now = new Date().toISOString();
        const shouldOpenAssistant = level !== 'popup';

        const intervention: Intervention = {
          id: `int_${Date.now()}`,
          triggerId,
          triggerType,
          startedAt: now,
          acknowledgedAt: shouldOpenAssistant ? now : undefined,
          status: shouldOpenAssistant ? 'in_progress' : 'pending',
          currentLevel: level,
        };

        set({
          currentIntervention: intervention,
          monitoring: { ...get().monitoring, status: 'intervention' },
        });

        get().addEvent(
          'intervention.triggered',
          { type: 'system', id: intervention.id },
          { triggerId, triggerType, level },
          { importance: 'high' }
        );

        if (shouldOpenAssistant) {
          const context = buildInterventionContext(triggerType, get().healthMetrics);
          set((state) => ({
            conversation: {
              ...state.conversation,
              isOpen: true,
              style: level,
              source: 'intervention',
              messages: [],
              context,
            },
          }));
          get().addEvent(
            'conversation.started',
            { type: 'system', id: 'conversation' },
            { style: level, source: 'intervention', hasContext: true }
          );
          openInterventionAssistant({
            level,
            triggerType,
            healthMetrics: get().healthMetrics,
            message,
            strategyPrompt,
          });
        }
      },

      acknowledgeIntervention: () => {
        const current = get().currentIntervention;
        if (!current) return;

        set({
          currentIntervention: {
            ...current,
            status: 'acknowledged',
            acknowledgedAt: new Date().toISOString(),
          },
        });

        get().addEvent(
          'intervention.acknowledged',
          { type: 'system', id: current.id },
          { triggerType: current.triggerType }
        );
      },

      escalateIntervention: () => {
        const current = get().currentIntervention;
        const nextLevel: Intervention['currentLevel'] = 'strategy';

        if (current && current.currentLevel !== nextLevel) {
          set({
            currentIntervention: {
              ...current,
              currentLevel: nextLevel,
              status: 'in_progress',
            },
          });

          get().addEvent(
            'intervention.escalated',
            { type: 'system', id: current.id },
            { from: current.currentLevel, to: nextLevel },
            { importance: 'high' }
          );
          openInterventionAssistant({
            level: nextLevel,
            triggerType: current.triggerType,
            healthMetrics: get().healthMetrics,
            message: useUIStore.getState().language === 'zh'
              ? '当前问题需要更直接的收缩和优先级重排。请给我一个今天就能执行的恢复方案。'
              : 'This needs a more direct reset and reprioritization. Give me a recovery plan I can execute today.',
            strategyPrompt: useUIStore.getState().language === 'zh'
              ? '请先指出最该停止或延后的项目，再给出一条可立即执行的恢复动作。'
              : 'First identify what should stop or be delayed, then give one recovery action I can execute immediately.',
          });
        }
      },

      resolveIntervention: (resolution) => {
        const current = get().currentIntervention;
        if (!current) return;

        const resolved: Intervention = {
          ...current,
          status: 'resolved',
          resolvedAt: new Date().toISOString(),
          resolution,
        };

        set((state) => ({
          currentIntervention: null,
          interventionHistory: [resolved, ...state.interventionHistory].slice(0, 100),
          monitoring: { ...state.monitoring, status: 'watching' },
        }));

        get().closeConversation();
        get().updateTriggerCooldown(current.triggerId);

        get().addEvent(
          'intervention.resolved',
          { type: 'system', id: current.id },
          { resolution },
          { importance: 'medium' }
        );
      },

      dismissIntervention: () => {
        const current = get().currentIntervention;
        if (!current) return;

        const dismissed: Intervention = {
          ...current,
          status: 'dismissed',
          resolvedAt: new Date().toISOString(),
        };

        set((state) => ({
          currentIntervention: null,
          interventionHistory: [dismissed, ...state.interventionHistory].slice(0, 100),
          monitoring: { ...state.monitoring, status: 'watching' },
        }));

        get().closeConversation();
        get().updateTriggerCooldown(current.triggerId);

        get().addEvent(
          'intervention.dismissed',
          { type: 'system', id: current.id },
          { triggerType: current.triggerType }
        );
      },

      updateTriggerCooldown: (triggerId) => {
        set((state) => ({
          triggers: state.triggers.map((t) =>
            t.id === triggerId ? { ...t, lastTriggered: new Date().toISOString() } : t
          ),
        }));
      },

      // ========== 对话系统 ==========

      openConversation: (style, context, source = 'user') => {
        set({
          conversation: {
            isOpen: true,
            style,
            source,
            messages: [],
            context: context ?? null,
          },
        });

        get().addEvent(
          'conversation.started',
          { type: 'system', id: 'conversation' },
          { style, source, hasContext: !!context }
        );
      },

      closeConversation: () => {
        const conversation = get().conversation;

        set({
          conversation: {
            ...initialState.conversation,
          },
        });

        if (conversation.messages.length > 0) {
          get().addEvent(
            'conversation.ended',
            { type: 'system', id: 'conversation' },
            { messageCount: conversation.messages.length, style: conversation.style, source: conversation.source }
          );
        }
      },

      addMessage: (message) => {
        const id = createPrefixedId('msg', 6);
        const fullMessage: ConversationMessage = {
          ...message,
          id,
          timestamp: new Date().toISOString(),
        };

        set((state) => ({
          conversation: {
            ...state.conversation,
            messages: [...state.conversation.messages, fullMessage],
          },
        }));

        // 记录事件
        const eventType = message.role === 'user' ? 'conversation.user_message' : 'conversation.ai_response';
        get().addEvent(eventType, { type: 'system', id: 'conversation' }, { role: message.role, hasActions: !!message.suggestedActions?.length });
      },

      confirmAction: (messageId, actionId, params) => {
        set((state) => ({
          conversation: {
            ...state.conversation,
            messages: state.conversation.messages.map((m) =>
              m.id === messageId
                ? { ...m, confirmedAction: { actionId, params } }
                : m
            ),
          },
        }));

        get().addEvent(
          'conversation.action_taken',
          { type: 'system', id: 'conversation' },
          { actionId, params },
          { importance: 'medium' }
        );
      },

      // ========== 复盘系统 ==========

      addReflection: (reflection) => {
        set((state) => ({
          reflections: [reflection, ...state.reflections].slice(0, 500),
        }));

        get().addEvent(
          'reflection.task_completed',
          { type: 'task', id: reflection.taskId, name: reflection.taskName },
          { satisfaction: reflection.satisfactionScore, energyState: reflection.energyState }
        );
      },

      addSummary: (summary) => {
        set((state) => ({
          summaries: [...state.summaries, summary].sort(
            (a, b) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime()
          ),
        }));

        get().addEvent(
          'summary.generated',
          { type: 'system', id: summary.id },
          { summaryType: summary.type, startDate: summary.startDate, endDate: summary.endDate, stats: summary.stats }
        );
      },

      updateSummary: (id, updates) =>
        set((state) => ({
          summaries: state.summaries.map((s) =>
            s.id === id ? { ...s, ...updates } : s
          ),
        })),

      getSummariesByType: (type) => {
        return get().summaries.filter(s => s.type === type);
      },

      getSummaryById: (id) => {
        return get().summaries.find(s => s.id === id);
      },

      // ========== DDL 追踪 ==========

      recordDeadlinePostpone: (taskId) => {
        const current = get().deadlinePostponeMap[taskId] || 0;
        const newCount = current + 1;

        set((state) => ({
          deadlinePostponeMap: {
            ...state.deadlinePostponeMap,
            [taskId]: newCount,
          },
        }));

        return newCount;
      },

      clearDeadlinePostpone: (taskId) => {
        set((state) => {
          const { [taskId]: _, ...rest } = state.deadlinePostponeMap;
          return { deadlinePostponeMap: rest };
        });
      },

      // ========== 数据管理 ==========

      exportPlannerData: () => {
        return JSON.stringify(pickPlannerState(get()), null, 2);
      },

      resetPlannerData: () => {
        set(initialState);
      },
    }),
    {
      name: 'priaxis:planner',
      storage: createJSONStorage(() => createStorageAdapter()),
      partialize: (state) => pickPlannerState(state),
      // Merge function to ensure new triggers are added to existing persisted triggers
      merge: (persistedState: unknown, currentState: PlannerState & PlannerActions) => {
        const persisted = persistedState as Partial<PlannerState>;

        // Merge triggers: keep user preferences (enabled/disabled) but add new triggers
        const persistedTriggers = (persisted.triggers || []).map((trigger) => ({
          ...trigger,
          response: {
            ...trigger.response,
            level: normalizeTriggerLevel(trigger.response.level as 'popup' | 'nudge' | 'strategy' | 'friend' | 'coach'),
            strategyPrompt: trigger.response.strategyPrompt || (trigger.response as { coachPrompt?: string }).coachPrompt,
          },
        }));
        const persistedTriggerIds = new Set(persistedTriggers.map(t => t.id));

        // Find new triggers that don't exist in persisted state
        const newTriggers = DEFAULT_TRIGGERS.filter(t => !persistedTriggerIds.has(t.id));

        if (newTriggers.length > 0) {
          console.log('[PlannerStore] Adding new triggers:', newTriggers.map(t => t.id));
        }

        // Clear autoOpenEligible on all recommendations — the monitor engine
        // will recalculate the correct flags on its first tick. Without this,
        // stale persisted flags cause the AI assistant to auto-open on every refresh.
        const recommendations = (persisted.monitorRecommendations || []).map((r) => ({
          ...r,
          autoOpenEligible: false,
        }));

        // Clear pending interventions — their in-memory hasShown guard resets on
        // refresh, causing the popup to re-appear for stale interventions.
        const intervention = persisted.currentIntervention?.status === 'pending'
          ? null
          : persisted.currentIntervention;

        return {
          ...currentState,
          ...persisted,
          monitorRecommendations: recommendations,
          monitorInsights: persisted.monitorObservations || persisted.monitorInsights || currentState.monitorObservations,
          currentIntervention: intervention
            ? {
                ...intervention,
                currentLevel: normalizeTriggerLevel(
                  intervention.currentLevel as 'popup' | 'nudge' | 'strategy' | 'friend' | 'coach'
                ),
              }
            : null,
          conversation: persisted.conversation
            ? {
                ...currentState.conversation,
                ...persisted.conversation,
                messages: (persisted.conversation.messages || []).map((message) => ({
                  ...message,
                  role: normalizeConversationRole(
                    message.role as 'user' | 'assistant' | 'friend' | 'coach' | 'system' | undefined
                  ),
                })),
                style: normalizeTriggerLevel(
                  ((persisted.conversation as { style?: PlannerState['conversation']['style']; mode?: 'friend' | 'coach' }).style
                    || (persisted.conversation as { mode?: 'friend' | 'coach' }).mode
                    || 'nudge') as 'popup' | 'nudge' | 'strategy' | 'friend' | 'coach'
                ) === 'strategy' ? 'strategy' : 'nudge',
                source: persisted.conversation.source || 'user',
              }
            : currentState.conversation,
          // Merge triggers: persisted + new ones
          triggers: [...persistedTriggers, ...newTriggers],
        };
      },
    }
  )
);

export default usePlannerStore;
