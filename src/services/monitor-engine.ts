/**
 * Monitor Engine
 * 后台监测引擎 - 定期检查健康指标并触发干预
 */

import { usePlannerStore } from '../stores/planner-store';
import { useGameStore } from '../stores/game-store';
import { selectTasks, selectArchivedTasks, selectQuests, selectActiveSeasons } from '../stores/selectors';
import { usePomodoroStore } from '../stores/pomodoro-store';
import { useUIStore } from '../stores/ui-store';
import type {
  HealthMetrics,
  DesignHealthMetrics,
  AtRiskQuest,
  InterventionTrigger,
  PlannerEvent,
  TaskReflection,
  PlannerLanguage,
} from '../types/planner';
import type { MainQuest, Season } from '../types/task';
import { buildPlanningSnapshot } from './planning-snapshot';
import { buildObservations } from './observation-engine';
import { buildRecommendations } from './orchestrator-service';
import { toDateKey } from '../stores/helpers/date-utils';

// ==================== 配置 ====================

const CHECK_INTERVAL = 10 * 60 * 1000; // 10 分钟

// ==================== MonitorEngine Class ====================

class MonitorEngine {
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private manualCheckTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private isRunning = false;
  private unsubPlannerStore?: () => void;

  // ========== 生命周期 ==========

  start() {
    if (this.isRunning) {
      console.log('[Monitor] Already running');
      return;
    }

    console.log('[Monitor] Starting...');
    this.isRunning = true;

    // 立即执行一次
    this.tick();

    // 设置定时器
    this.intervalId = setInterval(() => this.tick(), CHECK_INTERVAL);

    // 监听任务完成事件以立即触发检查
    this.unsubPlannerStore = usePlannerStore.subscribe((state, prevState) => {
      const newEvents = Array.isArray(state.eventStream) ? state.eventStream : [];
      const prevEvents = Array.isArray(prevState?.eventStream) ? prevState.eventStream : [];
      const latestEvent = newEvents[0];
      const previousLatestEventId = prevEvents[0]?.id;

      if (!latestEvent || latestEvent.id === previousLatestEventId) {
        return;
      }

      if (latestEvent.type === 'task.completed' || latestEvent.type === 'task.checklist_tick') {
        console.log('[Monitor] Task completed or tick event detected, scheduling manual check');
        this.scheduleManualCheck();
      }
    });

    // 更新 store 状态
    usePlannerStore.getState().startMonitoring();
  }

  stop() {
    if (!this.isRunning) return;

    console.log('[Monitor] Stopping...');

    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }

    if (this.unsubPlannerStore) {
      this.unsubPlannerStore();
      this.unsubPlannerStore = undefined;
    }

    if (this.manualCheckTimeoutId) {
      clearTimeout(this.manualCheckTimeoutId);
      this.manualCheckTimeoutId = null;
    }

    this.isRunning = false;
    usePlannerStore.getState().stopMonitoring();
  }

  isActive() {
    return this.isRunning;
  }

  // ========== 主循环 ==========

  private async tick() {
    console.log('[Monitor] Tick at', new Date().toISOString());

    try {
      const language = useUIStore.getState().language;

      // 1. 收集指标
      const metrics = this.collectMetrics();
      const designHealth = this.collectDesignHealth(language);

      // 2. 评估状态
      const { status, reasons } = this.evaluateStatus(metrics, designHealth, language);
      const plannerStore = usePlannerStore.getState();
      const snapshot = buildPlanningSnapshot({ metrics, designHealth });
      const observations = buildObservations({
        snapshot,
        previousObservations: plannerStore.monitorObservations,
        language,
      });
      const recommendations = buildRecommendations({
        observations,
        previousRecommendations: plannerStore.monitorRecommendations,
      });

      // 3. 更新 store
      plannerStore.updateHealthMetrics(metrics);
      plannerStore.updateDesignHealth(designHealth);
      plannerStore.setOverallStatus(status, reasons);
      plannerStore.setMonitorObservations(observations);
      plannerStore.setMonitorRecommendations(recommendations);

      // 4. 检查触发器
      const triggeredTrigger = this.checkTriggers(metrics, designHealth, status);

      // 5. 执行干预（如果有）
      if (triggeredTrigger && !plannerStore.currentIntervention) {
        plannerStore.triggerIntervention(triggeredTrigger.id, triggeredTrigger.type);
      }

      // 6. 记录系统事件
      plannerStore.addEvent(
        'system.monitor_tick',
        { type: 'system', id: 'monitor' },
        {
          status,
          metrics: {
            timeSinceLastCompletion: metrics.timeSinceLastCompletion,
            todayCompletionRate: metrics.todayCompletionRate,
            overdueTasksCount: metrics.overdueTasksCount,
          }
        }
      );

    } catch (error) {
      console.error('[Monitor] Tick failed:', error);
    }
  }

  private scheduleManualCheck() {
    if (this.manualCheckTimeoutId) {
      clearTimeout(this.manualCheckTimeoutId);
    }

    this.manualCheckTimeoutId = setTimeout(() => {
      this.manualCheckTimeoutId = null;
      if (this.isRunning) {
        void this.manualCheck();
      }
    }, 2000);
  }

  private collectDesignHealth(language: PlannerLanguage): DesignHealthMetrics {
    const gameState = useGameStore.getState();
    const plannerState = usePlannerStore.getState();
    const now = new Date();
    const isZh = language === 'zh';
    const activeSeasons: Season[] = selectActiveSeasons(gameState);
    const activeQuests: MainQuest[] = selectQuests(gameState).filter((quest) => quest.status === 'active');

    let entitiesMissingBreakdownCount = 0;
    let entitiesMissingDeadlineCount = 0;
    let entitiesWithWeakDefinitionCount = 0;
    let entitiesWithMisalignedTimeboxCount = 0;
    let needsReviewItems = 0;

    activeSeasons.forEach((season) => {
      if (!season.endDate) {
        entitiesMissingDeadlineCount += 1;
      }
      const seasonQuests = activeQuests.filter((quest) => quest.seasonId === season.id);
      if (seasonQuests.length === 0) {
        entitiesMissingBreakdownCount += 1;
      }
    });

    activeQuests.forEach((quest) => {
      if (!quest.deadline) {
        entitiesMissingDeadlineCount += 1;
      }
      if (!quest.definitionOfDone?.trim()) {
        entitiesWithWeakDefinitionCount += 1;
      }
      if (quest.startDate && quest.deadline) {
        const duration = Math.ceil((new Date(quest.deadline).getTime() - new Date(quest.startDate).getTime()) / (1000 * 60 * 60 * 24));
        if (duration > 14 || duration < 1) {
          entitiesWithMisalignedTimeboxCount += 1;
        }
      }
      if (quest.status === 'active' && quest.progress < 100 && !quest.review && new Date(quest.deadline || now.toISOString()) < now) {
        needsReviewItems += 1;
      }
    });

    const recentAIDesignFailures = plannerState.eventStream.filter((event) =>
      event.type === 'design.generation_failed' &&
      Date.now() - new Date(event.timestamp).getTime() <= 7 * 24 * 60 * 60 * 1000
    ).length;

    const appliedEvents = plannerState.eventStream.filter((event) => event.type === 'design.patch_applied');
    const staleDraftCount = plannerState.eventStream.filter((event) => {
      if (event.type !== 'design.patch_previewed') return false;
      const previewedAt = new Date(event.timestamp).getTime();
      if (Date.now() - previewedAt <= 24 * 60 * 60 * 1000) return false;

      return !appliedEvents.some((appliedEvent) =>
        appliedEvent.entity.type === event.entity.type &&
        appliedEvent.entity.id === event.entity.id &&
        new Date(appliedEvent.timestamp).getTime() > previewedAt
      );
    }).length;

    const reasons: string[] = [];
    let severity = 0;
    if (entitiesMissingDeadlineCount > 0) {
      reasons.push(
        isZh
          ? `${entitiesMissingDeadlineCount} 个设计实体缺少 deadline`
          : `${entitiesMissingDeadlineCount} design entities are missing deadlines`
      );
      severity += 1;
    }
    if (entitiesMissingBreakdownCount > 0) {
      reasons.push(
        isZh
          ? `${entitiesMissingBreakdownCount} 个设计实体缺少 breakdown`
          : `${entitiesMissingBreakdownCount} design entities are missing breakdowns`
      );
      severity += 1;
    }
    if (entitiesWithMisalignedTimeboxCount > 0) {
      reasons.push(
        isZh
          ? `${entitiesWithMisalignedTimeboxCount} 个实体的时间盒不合理`
          : `${entitiesWithMisalignedTimeboxCount} entities have unrealistic timeboxes`
      );
      severity += 1;
    }
    if (recentAIDesignFailures > 0) {
      reasons.push(
        isZh
          ? `最近 ${recentAIDesignFailures} 次 AI 设计生成失败`
          : `${recentAIDesignFailures} AI design generations failed recently`
      );
      severity += 1;
    }

    return {
      staleDraftCount,
      entitiesMissingBreakdownCount,
      entitiesMissingDeadlineCount,
      entitiesWithWeakDefinitionCount,
      entitiesWithMisalignedTimeboxCount,
      recentAIDesignFailures,
      needsReviewItems,
      overallStatus: severity >= 3 ? 'red' : severity >= 1 ? 'yellow' : 'green',
      statusReasons: reasons,
      lastUpdated: now.toISOString(),
    };
  }

  // ========== 指标收集 ==========

  private collectMetrics(): HealthMetrics {
    const gameState = useGameStore.getState();
    const plannerState = usePlannerStore.getState();

    const now = new Date();
    const todayKey = toDateKey(now);

    // A task counts as "today's" if the user planned it for today (deadline
    // matches today) OR engaged with it today (created or completed today).
    // Includes archived tasks so completed-then-archived tasks still
    // contribute to the day's completion rate.
    const matchesToday = (iso?: string) => {
      if (!iso) return false;
      const d = new Date(iso);
      return !Number.isNaN(d.getTime()) && toDateKey(d) === todayKey;
    };
    const isCompleted = (t: { completed?: boolean; status?: string }) =>
      !!t.completed || t.status === 'completed';

    const allTasks = [
      ...(selectTasks(gameState) || []),
      ...(selectArchivedTasks(gameState) || []),
    ];
    const todayTasks = allTasks.filter(t =>
      t.deadline === todayKey ||
      matchesToday(t.completedAt) ||
      matchesToday(t.createdAt)
    );

    const completedToday = todayTasks.filter(isCompleted).length;
    const todayCompletionRate = todayTasks.length > 0
      ? (completedToday / todayTasks.length) * 100
      : 100;

    // 计算一二三方法加权完成率
    // 创造型任务 80% 权重, 税收型 15%, 维护型 5%
    const taskWeights = { creative: 0.80, tax: 0.15, maintenance: 0.05 };
    let totalWeight = 0;
    let completedWeight = 0;

    for (const task of todayTasks) {
      const taskType = task.taskType || 'creative';
      const weight = taskWeights[taskType as keyof typeof taskWeights] || 0.10;
      totalWeight += weight;
      if (isCompleted(task)) {
        completedWeight += weight;
      }
    }

    // 如果没有任务，按类型预期计算（假设应该有 1 个创造 + 2 个税收 + 3 个维护）
    const weightedCompletionRate = totalWeight > 0
      ? (completedWeight / totalWeight) * 100
      : 100;

    // 计算最后完成时间
    const timeSinceLastCompletion = this.calculateTimeSinceLastCompletion(plannerState.eventStream);

    // 统计逾期任务
    const overdueTasksCount = allTasks.filter(t => {
      if (t.completed) return false;
      if (!t.deadline) return false;
      return new Date(t.deadline) < now;
    }).length;

    // 统计逾期副本
    const allQuests = selectQuests(gameState);
    const overdueQuestsCount = allQuests.filter(q => {
      if (q.status !== 'active') return false;
      if (!q.deadline) return false;
      return new Date(q.deadline) < now;
    }).length;

    const overdueChaptersCount = 0;

    // 检查 DDL 一致性（任务 DDL > 副本 DDL）
    let inconsistentDeadlinesCount = 0;

    // 任务 DDL > 副本 DDL
    for (const task of allTasks) {
      if (!task.deadline || !task.linkedMainQuestId) continue;
      const linkedQuest = allQuests.find(q => q.id === task.linkedMainQuestId);
      if (linkedQuest?.deadline && new Date(task.deadline) > new Date(linkedQuest.deadline)) {
        inconsistentDeadlinesCount++;
      }
    }

    // 分析风险副本
    const atRiskQuests = this.analyzeQuestRisks(selectQuests(gameState));

    // 获取 DDL 推迟记录
    const deadlinePostponeMap = plannerState.deadlinePostponeMap;

    // 计算周趋势
    const weeklyTrend = this.calculateWeeklyTrend(plannerState.eventStream);

    // 推断精力模式
    const energyPattern = this.inferEnergyPattern(plannerState.reflections);
    const seasonBalance = this.analyzeSeasonBalance(
      plannerState.eventStream,
      selectActiveSeasons(gameState),
      selectQuests(gameState)
    );

    return {
      timeSinceLastCompletion,
      todayCompletionRate,
      todayCompletedCount: completedToday,
      todayTotalCount: todayTasks.length,
      weightedCompletionRate,
      overFocusScore: seasonBalance.overFocusScore,
      overFocusSeason: seasonBalance.overFocusSeason,
      neglectedSeasons: seasonBalance.neglectedSeasons,
      overdueTasksCount,
      overdueQuestsCount,
      overdueChaptersCount,
      inconsistentDeadlinesCount,
      deadlinePostponeMap,
      atRiskQuests,
      weeklyTrend,
      energyPattern,
      overallStatus: 'green', // 将在 evaluateStatus 中计算
      statusReasons: [],
      lastUpdated: now.toISOString(),
    };
  }

  private analyzeSeasonBalance(
    eventStream: PlannerEvent[],
    seasons: Season[],
    quests: MainQuest[]
  ): Pick<HealthMetrics, 'overFocusScore' | 'overFocusSeason' | 'neglectedSeasons'> {
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const activeSeasons = seasons.filter((season) => season.status === 'active');
    const seasonNameById = new Map(activeSeasons.map((season) => [season.id, season.name]));
    const seasonByQuestId = new Map(quests.map((quest) => [quest.id, quest.seasonId]));
    const completionCounts = new Map<string, number>();

    const recentCompletions = eventStream.filter((event) =>
      event.type === 'task.completed' &&
      new Date(event.timestamp).getTime() >= sevenDaysAgo
    );

    recentCompletions.forEach((event) => {
      const payload = event.payload || {};
      const linkedSeasonId = typeof payload.linkedSeasonId === 'string'
        ? payload.linkedSeasonId
        : typeof payload.linkedQuestId === 'string'
          ? seasonByQuestId.get(payload.linkedQuestId)
          : undefined;

      if (!linkedSeasonId) return;
      completionCounts.set(linkedSeasonId, (completionCounts.get(linkedSeasonId) || 0) + 1);
    });

    let dominantSeasonId: string | null = null;
    let dominantCount = 0;
    for (const [seasonId, count] of completionCounts.entries()) {
      if (count > dominantCount) {
        dominantSeasonId = seasonId;
        dominantCount = count;
      }
    }

    const totalTaggedCompletions = Array.from(completionCounts.values()).reduce((sum, count) => sum + count, 0);
    const neglectedSeasons = activeSeasons
      .filter((season) => {
        const seasonStartedAt = new Date(season.startDate || season.createdAt || 0).getTime();
        const hasBeenActiveLongEnough = Number.isFinite(seasonStartedAt) && seasonStartedAt <= sevenDaysAgo;
        return hasBeenActiveLongEnough && !completionCounts.has(season.id);
      })
      .map((season) => season.name);

    return {
      overFocusScore: totalTaggedCompletions > 0 ? Math.round((dominantCount / totalTaggedCompletions) * 100) : 0,
      overFocusSeason: dominantSeasonId ? seasonNameById.get(dominantSeasonId) || null : null,
      neglectedSeasons,
    };
  }

  private sessionStartTime = Date.now();

  private calculateTimeSinceLastCompletion(eventStream: PlannerEvent[]): number {
    // Include both task completions and checklist ticks as "productive output"
    const productiveEvents = eventStream.filter((e: PlannerEvent) =>
      e.type === 'task.completed' || e.type === 'task.checklist_tick'
    );

    if (productiveEvents.length === 0) {
      // 检查 game store 的 archived tasks
      const archivedTasks = selectArchivedTasks(useGameStore.getState()) || [];
      const lastArchived = archivedTasks
        .filter(t => t.archivedAt)
        .sort((a, b) => new Date(b.archivedAt!).getTime() - new Date(a.archivedAt!).getTime())[0];

      if (lastArchived?.archivedAt) {
        return Math.round((Date.now() - new Date(lastArchived.archivedAt).getTime()) / 60000);
      }

      // 没有记录，计算本次会话时长
      return Math.round((Date.now() - this.sessionStartTime) / 60000);
    }

    const lastProductive = new Date(productiveEvents[0].timestamp);
    return Math.round((Date.now() - lastProductive.getTime()) / 60000); // 分钟
  }

  private analyzeQuestRisks(quests: MainQuest[]): AtRiskQuest[] {
    const atRisk: AtRiskQuest[] = [];
    const now = new Date();
    const allTasks = selectTasks(useGameStore.getState()) || [];

    for (const quest of quests) {
      if (quest.status !== 'active') continue;
      if (!quest.deadline) continue;

      const deadline = new Date(quest.deadline);
      const daysRemaining = Math.ceil((deadline.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

      // Check if quest has linked tasks (i.e. already decomposed and being worked on)
      const linkedTasks = allTasks.filter(t => t.linkedMainQuestId === quest.id);
      const hasLinkedTasks = linkedTasks.length > 0;
      const linkedCompleted = linkedTasks.filter(t => t.completed).length;

      // Count pomodoro focus across linked tasks as a signal of active work
      const totalPomos = linkedTasks.reduce((sum, t) => sum + (t.pomodoroCount || 0), 0);

      // Check if user is currently in a pomo session for a task linked to this quest
      const pomoState = usePomodoroStore.getState();
      const isActivelyFocused = pomoState.isRunning &&
        pomoState.linkedTaskId &&
        linkedTasks.some(t => t.id === pomoState.linkedTaskId);

      // If quest has linked tasks, use task completion ratio as effective progress,
      // and give partial credit for pomodoro work on incomplete tasks
      let effectiveProgress = quest.progress || 0;
      if (hasLinkedTasks) {
        const completionProgress = (linkedCompleted / linkedTasks.length) * 100;
        // Give partial credit for pomo work: each pomo on an incomplete task
        // counts as incremental progress toward that task
        const incompleteTasks = linkedTasks.filter(t => !t.completed);
        const pomoProgressBonus = incompleteTasks.length > 0
          ? (incompleteTasks.reduce((sum, t) => sum + Math.min(t.pomodoroCount || 0, 4), 0) /
            (incompleteTasks.length * 4)) * (100 / linkedTasks.length)
          : 0;
        effectiveProgress = Math.max(effectiveProgress, completionProgress + pomoProgressBonus);
      }

      // If user is actively in a pomo session for this quest, skip the alert entirely
      if (isActivelyFocused) continue;

      if (daysRemaining <= 0 && effectiveProgress < 100) {
        // 已逾期
        atRisk.push({
          questId: quest.id,
          questTitle: quest.title,
          deadline: quest.deadline,
          currentProgress: effectiveProgress,
          requiredDailyProgress: 100, // 需要立即完成
          riskLevel: 'critical',
          suggestedAction: 'prune',
        });
      } else if (daysRemaining <= 3 && daysRemaining > 0) {
        const remainingProgress = 100 - effectiveProgress;
        const requiredDailyProgress = remainingProgress / daysRemaining;

        // If tasks exist and have pomo work, raise the threshold further
        // to avoid nagging about quests that are already in progress
        const threshold = hasLinkedTasks ? (totalPomos > 0 ? 60 : 50) : 30;

        if (requiredDailyProgress > threshold) {
          atRisk.push({
            questId: quest.id,
            questTitle: quest.title,
            deadline: quest.deadline,
            currentProgress: effectiveProgress,
            requiredDailyProgress,
            riskLevel: requiredDailyProgress > 50 ? 'high' : 'medium',
            suggestedAction: requiredDailyProgress > 50 ? 'extend' : 'accelerate',
          });
        }
      }
    }

    return atRisk;
  }

  private calculateWeeklyTrend(eventStream: PlannerEvent[]): 'improving' | 'stable' | 'declining' {
    const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const twoWeeksAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);

    const thisWeekCompletions = eventStream.filter((e: PlannerEvent) =>
      e.type === 'task.completed' && new Date(e.timestamp) > oneWeekAgo
    ).length;

    const lastWeekCompletions = eventStream.filter((e: PlannerEvent) =>
      e.type === 'task.completed' &&
      new Date(e.timestamp) > twoWeeksAgo &&
      new Date(e.timestamp) <= oneWeekAgo
    ).length;

    if (lastWeekCompletions === 0) return 'stable';

    const ratio = thisWeekCompletions / lastWeekCompletions;
    if (ratio > 1.1) return 'improving';
    if (ratio < 0.9) return 'declining';
    return 'stable';
  }

  private inferEnergyPattern(reflections: TaskReflection[]): 'high' | 'medium' | 'low' {
    const recent = reflections.slice(0, 10);
    if (recent.length === 0) return 'medium';

    const avgEnergy = recent.reduce((sum: number, r: TaskReflection) => {
      if (r.energyState === 'high') return sum + 3;
      if (r.energyState === 'medium') return sum + 2;
      return sum + 1;
    }, 0) / recent.length;

    if (avgEnergy > 2.3) return 'high';
    if (avgEnergy < 1.7) return 'low';
    return 'medium';
  }

  // ========== 状态评估 ==========

  private evaluateStatus(
    metrics: HealthMetrics,
    designHealth: DesignHealthMetrics,
    language: PlannerLanguage
  ): { status: 'green' | 'yellow' | 'red'; reasons: string[] } {
    const reasons: string[] = [];
    let score = 0; // 0 = green, 1-2 = yellow, 3+ = red

    const now = new Date();
    const currentHour = now.getHours();
    const isZh = language === 'zh';

    // 规则 1: 2小时无产出
    if (metrics.timeSinceLastCompletion > 120) {
      score += 1;
      reasons.push(
        isZh
          ? `已 ${Math.round(metrics.timeSinceLastCompletion / 60)} 小时无任务完成`
          : `No task completed for ${Math.round(metrics.timeSinceLastCompletion / 60)} hours`
      );
    }

    // 规则 2: 今日完成率低 + 时间已晚
    if (currentHour >= 18 && metrics.todayCompletionRate < 60 && metrics.todayTotalCount > 0) {
      score += 2;
      reasons.push(
        isZh
          ? `今日完成率仅 ${metrics.todayCompletionRate.toFixed(0)}%`
          : `Today's completion rate is only ${metrics.todayCompletionRate.toFixed(0)}%`
      );
    }

    // 规则 3: 有高风险副本
    const criticalQuests = metrics.atRiskQuests.filter(q => q.riskLevel === 'critical' || q.riskLevel === 'high');
    if (criticalQuests.length > 0) {
      score += 2;
      reasons.push(
        isZh
          ? `${criticalQuests.length} 个副本处于高风险状态`
          : `${criticalQuests.length} quests are in a high-risk state`
      );
    }

    // 规则 4: DDL 被推迟多次
    const frequentPostpones = Object.values(metrics.deadlinePostponeMap).filter(count => count >= 2);
    if (frequentPostpones.length > 0) {
      score += 1;
      reasons.push(
        isZh
          ? `${frequentPostpones.length} 个任务 DDL 被推迟多次`
          : `${frequentPostpones.length} tasks have had deadlines postponed multiple times`
      );
    }

    // 规则 5: 逾期任务
    if (metrics.overdueTasksCount >= 3) {
      score += 2;
      reasons.push(
        isZh
          ? `有 ${metrics.overdueTasksCount} 个逾期任务`
          : `${metrics.overdueTasksCount} tasks are overdue`
      );
    } else if (metrics.overdueTasksCount > 0) {
      score += 1;
      reasons.push(
        isZh
          ? `有 ${metrics.overdueTasksCount} 个逾期任务`
          : `${metrics.overdueTasksCount} tasks are overdue`
      );
    }

    // 规则 6: 周趋势下降
    if (metrics.weeklyTrend === 'declining') {
      score += 1;
      reasons.push(isZh ? '本周完成量相比上周有所下降' : 'This week is trending down versus last week');
    }

    if (metrics.overFocusScore >= 70 && metrics.overFocusSeason) {
      score += 1;
      reasons.push(
        isZh
          ? `最近 ${metrics.overFocusScore}% 的活动集中在 ${metrics.overFocusSeason}`
          : `${metrics.overFocusScore}% of recent activity is concentrated in ${metrics.overFocusSeason}`
      );
    }

    if (metrics.neglectedSeasons.length > 0) {
      score += 1;
      reasons.push(
        isZh
          ? `${metrics.neglectedSeasons.length} 个 season 已经 7 天以上没有活动`
          : `${metrics.neglectedSeasons.length} seasons have had no activity for 7+ days`
      );
    }

    if (designHealth.overallStatus === 'red') {
      score += 2;
      reasons.push(...designHealth.statusReasons.slice(0, 2));
    } else if (designHealth.overallStatus === 'yellow') {
      score += 1;
      reasons.push(...designHealth.statusReasons.slice(0, 1));
    }

    let status: 'green' | 'yellow' | 'red';
    if (score >= 3) {
      status = 'red';
    } else if (score >= 1) {
      status = 'yellow';
    } else {
      status = 'green';
    }

    return { status, reasons };
  }

  // ========== 触发器检查 ==========

  private checkTriggers(metrics: HealthMetrics, designHealth: DesignHealthMetrics, _status: 'green' | 'yellow' | 'red'): InterventionTrigger | null {
    const plannerState = usePlannerStore.getState();
    const triggers = plannerState.triggers.filter(t => t.enabled);

    console.log('[Monitor] === Checking Triggers ===');
    console.log('[Monitor] Enabled triggers:', triggers.map(t => t.id));
    console.log('[Monitor] Current metrics:', {
      timeSinceLastCompletion: metrics.timeSinceLastCompletion,
      todayCompletionRate: metrics.todayCompletionRate,
      overdueTasksCount: metrics.overdueTasksCount,
      atRiskQuestsCount: metrics.atRiskQuests.length,
    });

    const triggered: InterventionTrigger[] = [];

    for (const trigger of triggers) {
      // 检查冷却时间
      if (this.isOnCooldown(trigger)) {
        console.log(`[Monitor] ${trigger.id} - SKIPPED (cooldown until ${trigger.lastTriggered})`);
        continue;
      }

      // 检查时间窗口
      if (!this.isInTimeWindow(trigger)) {
        console.log(`[Monitor] ${trigger.id} - SKIPPED (outside time window)`);
        continue;
      }

      // 评估条件
      const conditionMet = this.evaluateTriggerCondition(trigger, metrics, designHealth);
      const metricValue = trigger.condition.metric === 'custom'
        ? 'custom'
        : trigger.condition.metric === 'atRiskQuests'
          ? metrics.atRiskQuests.length
          : trigger.condition.metric === 'neglectedSeasons'
            ? metrics.neglectedSeasons.length
          : metrics[trigger.condition.metric as keyof HealthMetrics];

      console.log(`[Monitor] ${trigger.id} - condition: ${conditionMet ? '✅ MET' : '❌ NOT MET'}`, {
        metric: trigger.condition.metric,
        operator: trigger.condition.operator,
        threshold: trigger.condition.threshold,
        actualValue: metricValue,
      });

      if (conditionMet) {
        triggered.push(trigger);
      }
    }

    console.log(`[Monitor] Triggered count: ${triggered.length}`);
    if (triggered.length === 0) return null;

    // 返回优先级最高的触发器
    const selected = triggered.sort((a, b) =>
      this.severityScore(b.response.level) - this.severityScore(a.response.level)
    )[0];
    console.log(`[Monitor] Selected trigger: ${selected.id} (level: ${selected.response.level})`);
    return selected;
  }

  private isOnCooldown(trigger: InterventionTrigger): boolean {
    if (!trigger.lastTriggered) return false;

    const lastTriggered = new Date(trigger.lastTriggered);
    const cooldownMs = trigger.cooldown * 60 * 1000;

    return Date.now() - lastTriggered.getTime() < cooldownMs;
  }

  private isInTimeWindow(trigger: InterventionTrigger): boolean {
    const timeWindow = trigger.condition.timeWindow;
    if (!timeWindow) return true;

    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();

    const [startHour, startMin] = timeWindow.start.split(':').map(Number);
    const [endHour, endMin] = timeWindow.end.split(':').map(Number);

    const startMinutes = startHour * 60 + startMin;
    const endMinutes = endHour * 60 + endMin;

    return currentMinutes >= startMinutes && currentMinutes <= endMinutes;
  }

  private evaluateTriggerCondition(trigger: InterventionTrigger, metrics: HealthMetrics, designHealth: DesignHealthMetrics): boolean {
    const { metric, operator, threshold } = trigger.condition;

    // 特殊处理
    if (metric === 'custom') {
      // DDL 推迟检查
      if (trigger.type === 'deadline_postponed_twice') {
        return Object.values(metrics.deadlinePostponeMap).some(count => count >= (threshold as number));
      }
      if (trigger.type === 'design_missing_deadline') {
        return designHealth.entitiesMissingDeadlineCount >= Number(threshold);
      }
      if (trigger.type === 'design_missing_breakdown') {
        return designHealth.entitiesMissingBreakdownCount >= Number(threshold);
      }
      if (trigger.type === 'design_timebox_misaligned') {
        return designHealth.entitiesWithMisalignedTimeboxCount >= Number(threshold);
      }
      if (trigger.type === 'design_generation_failed') {
        return designHealth.recentAIDesignFailures >= Number(threshold);
      }
      return false;
    }

    if (metric === 'atRiskQuests') {
      if (operator === 'has_items') {
        return metrics.atRiskQuests.length > 0;
      }
      return false;
    }

    if (metric === 'neglectedSeasons') {
      if (operator === 'has_items') {
        return metrics.neglectedSeasons.length > Number(threshold);
      }
      return false;
    }

    // 获取指标值
    const value = metrics[metric as keyof HealthMetrics];
    if (typeof value !== 'number') return false;

    // 比较
    switch (operator) {
      case '>': return value > (threshold as number);
      case '<': return value < (threshold as number);
      case '>=': return value >= (threshold as number);
      case '<=': return value <= (threshold as number);
      case '==': return value === threshold;
      default: return false;
    }
  }

  private severityScore(level: 'popup' | 'nudge' | 'strategy'): number {
    switch (level) {
      case 'strategy': return 3;
      case 'nudge': return 2;
      case 'popup': return 1;
      default: return 0;
    }
  }

  // ========== 手动触发 ==========

  /**
   * 手动执行一次检查（用于调试或用户请求）
   */
  async manualCheck() {
    if (this.manualCheckTimeoutId) {
      clearTimeout(this.manualCheckTimeoutId);
      this.manualCheckTimeoutId = null;
    }
    console.log('[Monitor] Manual check triggered');
    await this.tick();
  }

  /**
   * 获取当前状态摘要
   */
  getStatusSummary() {
    const plannerState = usePlannerStore.getState();
    return {
      isRunning: this.isRunning,
      status: plannerState.healthMetrics.overallStatus,
      reasons: plannerState.healthMetrics.statusReasons,
      lastCheck: plannerState.monitoring.lastCheckTime,
      currentIntervention: plannerState.currentIntervention?.triggerType || null,
    };
  }
}

// ==================== 单例导出 ====================

export const monitorEngine = new MonitorEngine();

// 导出类型以便测试
export type { MonitorEngine };
