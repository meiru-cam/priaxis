import type { MonitorObservation, PlannerLanguage } from '../types/planner';
import type { PlanningSnapshot } from './planning-snapshot';
import { useGameStore } from '../stores/game-store';
import { selectSeasonHistory } from '../stores/selectors';

function hasObservationChanged(previous: MonitorObservation | undefined, next: MonitorObservation) {
  if (!previous) return true;
  return (
    previous.category !== next.category ||
    previous.severity !== next.severity ||
    previous.scope !== next.scope ||
    previous.entityId !== next.entityId ||
    previous.seasonId !== next.seasonId ||
    previous.chapterId !== next.chapterId ||
    previous.questId !== next.questId ||
    previous.title !== next.title ||
    previous.message !== next.message ||
    previous.recommendedAction !== next.recommendedAction ||
    previous.reasonCode !== next.reasonCode
  );
}

interface BuildObservationParams {
  snapshot: PlanningSnapshot;
  previousObservations?: MonitorObservation[];
  now?: string;
  language: PlannerLanguage;
}

export function buildObservations(params: BuildObservationParams): MonitorObservation[] {
  const now = params.now || new Date().toISOString();
  const isZh = params.language === 'zh';
  const previousMap = new Map((params.previousObservations || []).map((item) => [item.id, item]));
  const observations: MonitorObservation[] = [];
  const { snapshot } = params;

  if (snapshot.healthMetrics.overdueTasksCount > 0) {
    observations.push({
      id: 'execution-overdue-tasks',
      category: 'execution',
      severity: snapshot.healthMetrics.overdueTasksCount >= 3 ? 'high' : 'medium',
      scope: 'system',
      title: isZh ? '任务执行已经积压' : 'Execution is backing up',
      message: isZh
        ? `当前有 ${snapshot.healthMetrics.overdueTasksCount} 个逾期任务，建议先清理今天最关键的阻塞项。`
        : `${snapshot.healthMetrics.overdueTasksCount} tasks are overdue. Clear the most important blocker first.`,
      recommendedAction: 'open_monitor_chat',
      reasonCode: 'overdue_tasks',
      createdAt: now,
      updatedAt: now,
    });
  }

  snapshot.healthMetrics.atRiskQuests.slice(0, 3).forEach((quest) => {
    observations.push({
      id: `quest-risk-${quest.questId}`,
      category: 'execution',
      severity: quest.riskLevel === 'critical' ? 'critical' : quest.riskLevel === 'high' ? 'high' : 'medium',
      scope: 'quest',
      entityId: quest.questId,
      questId: quest.questId,
      title: isZh ? `${quest.questTitle} 存在交付风险` : `${quest.questTitle} is at delivery risk`,
      message: isZh
        ? `当前进度 ${Math.round(quest.currentProgress)}%，按剩余时间需要日均推进 ${Math.ceil(quest.requiredDailyProgress)}%。`
        : `Progress is ${Math.round(quest.currentProgress)}%. At the current deadline, it needs about ${Math.ceil(quest.requiredDailyProgress)}% progress per day.`,
      recommendedAction: 'open_entity_editor',
      reasonCode: 'quest_at_risk',
      createdAt: now,
      updatedAt: now,
    });
  });

  if (snapshot.healthMetrics.overFocusScore >= 70 && snapshot.healthMetrics.overFocusSeason) {
    observations.push({
      id: 'balance-over-focus',
      category: 'execution',
      severity: 'medium',
      scope: 'system',
      title: isZh ? '最近注意力过度集中' : 'Recent activity is over-focused',
      message: isZh
        ? `你最近的 ${snapshot.healthMetrics.overFocusScore}% 活动都集中在 ${snapshot.healthMetrics.overFocusSeason}。可以顺手检查一下其他 seasons。`
        : `${snapshot.healthMetrics.overFocusScore}% of your recent activity has been in ${snapshot.healthMetrics.overFocusSeason}. Consider checking in on your other seasons.`,
      recommendedAction: 'open_monitor_chat',
      reasonCode: 'over_focus',
      createdAt: now,
      updatedAt: now,
    });
  }

  snapshot.activeSeasons
    .filter((season) => snapshot.healthMetrics.neglectedSeasons.includes(season.name))
    .forEach((season) => {
      observations.push({
        id: `balance-neglected-${season.id}`,
        category: 'execution',
        severity: 'medium',
        scope: 'season',
        entityId: season.id,
        seasonId: season.id,
        title: isZh ? `${season.name} 最近没有活动` : `${season.name} has been neglected`,
        message: isZh
          ? `${season.name} 已经 7 天以上没有完成记录了。`
          : `${season.name} has had no completed activity for 7+ days.`,
        recommendedAction: 'open_entity_editor',
        reasonCode: 'season_neglected',
        createdAt: now,
        updatedAt: now,
      });
    });

  if (snapshot.designHealth.entitiesMissingDeadlineCount > 0) {
    observations.push({
      id: 'design-missing-deadline',
      category: 'design',
      severity: 'medium',
      scope: 'system',
      title: isZh ? '存在缺少 deadline 的设计' : 'Some designs are missing deadlines',
      message: isZh
        ? `当前有 ${snapshot.designHealth.entitiesMissingDeadlineCount} 个主线/章节/副本缺少明确截止时间。`
        : `${snapshot.designHealth.entitiesMissingDeadlineCount} seasons, chapters, or quests are missing clear deadlines.`,
      recommendedAction: 'view_related_items',
      reasonCode: 'design_missing_deadline',
      createdAt: now,
      updatedAt: now,
    });
  }

  if (snapshot.designHealth.entitiesMissingBreakdownCount > 0) {
    observations.push({
      id: 'design-missing-breakdown',
      category: 'design',
      severity: 'high',
      scope: 'system',
      title: isZh ? '存在未拆解完成的设计' : 'Some designs are not broken down enough',
      message: isZh
        ? `当前有 ${snapshot.designHealth.entitiesMissingBreakdownCount} 个实体还没有拆到下一层可执行结构。`
        : `${snapshot.designHealth.entitiesMissingBreakdownCount} entities have not been broken down into the next actionable layer.`,
      recommendedAction: 'open_design_assistant',
      reasonCode: 'design_missing_breakdown',
      createdAt: now,
      updatedAt: now,
    });
  }

  if (snapshot.designHealth.entitiesWithMisalignedTimeboxCount > 0) {
    observations.push({
      id: 'design-timebox-misaligned',
      category: 'design',
      severity: 'medium',
      scope: 'system',
      title: isZh ? '时间盒设置不合理' : 'Some timeboxes look unrealistic',
      message: isZh
        ? `检测到 ${snapshot.designHealth.entitiesWithMisalignedTimeboxCount} 个章节或副本的时间范围不符合当前产品定义。`
        : `${snapshot.designHealth.entitiesWithMisalignedTimeboxCount} chapters or quests have time ranges that do not fit the current product definition.`,
      recommendedAction: 'open_design_assistant',
      reasonCode: 'design_timebox_misaligned',
      createdAt: now,
      updatedAt: now,
    });
  }

  if (snapshot.designHealth.recentAIDesignFailures > 0) {
    observations.push({
      id: 'design-generation-failed',
      category: 'design',
      severity: 'medium',
      scope: 'system',
      title: isZh ? '最近存在 AI 设计失败' : 'Recent AI design failures detected',
      message: isZh
        ? `最近 7 天内有 ${snapshot.designHealth.recentAIDesignFailures} 次 AI 设计生成失败。建议回到对应实体继续补充反馈。`
        : `${snapshot.designHealth.recentAIDesignFailures} AI design generations failed in the last 7 days. Revisit the related entity and add more feedback.`,
      recommendedAction: 'open_design_assistant',
      reasonCode: 'design_generation_failed',
      createdAt: now,
      updatedAt: now,
    });
  }

  snapshot.activeSeasons.forEach((season) => {
    if (!season.endDate) {
      observations.push({
        id: `season-no-deadline-${season.id}`,
        category: 'design',
        severity: 'medium',
        scope: 'season',
        entityId: season.id,
        seasonId: season.id,
        title: isZh ? `${season.name} 缺少截止时间` : `${season.name} is missing a deadline`,
        message: isZh
          ? '主线没有终点时间，会让章节和副本的设计失去约束。'
          : 'Without an end date, the season gives weak constraints to chapter and quest design.',
        recommendedAction: 'open_entity_editor',
        reasonCode: 'season_missing_deadline',
        createdAt: now,
        updatedAt: now,
      });
    }

  });

  // Evolution observations: near-complete seasons and category gaps
  snapshot.activeSeasons.forEach((season) => {
    const seasonQuests = snapshot.activeOrPausedQuests.filter((quest) => quest.seasonId === season.id);
    const avgProgress = seasonQuests.length > 0
      ? Math.round(seasonQuests.reduce((sum, q) => sum + (q.progress || 0), 0) / seasonQuests.length)
      : 0;

    if (avgProgress >= 80 && season.status === 'active') {
      observations.push({
        id: `evolution-near-complete-${season.id}`,
        category: 'design',
        severity: 'low',
        scope: 'season',
        entityId: season.id,
        seasonId: season.id,
        title: isZh ? `「${season.name}」即将完成` : `${season.name} is nearly complete`,
        message: isZh
          ? `主线进度已达 ${avgProgress}%，可以开始思考下一阶段的方向了。完成后系统会建议新主线。`
          : `This season is already at ${avgProgress}% progress. It may be time to think about what comes next.`,
        recommendedAction: 'open_entity_editor',
        reasonCode: 'evolution_near_complete',
        createdAt: now,
        updatedAt: now,
      });
    }
  });

  // Check for categories with no active season (evolution gap)
  const activeCategories = new Set(snapshot.activeSeasons.filter(s => s.status === 'active').map(s => s.category));
  const gameState = useGameStore.getState();
  const historicalCategories = new Set([
    ...snapshot.activeSeasons.map(s => s.category),
    ...selectSeasonHistory(gameState).map(s => s.category),
  ]);
  historicalCategories.forEach((category) => {
    if (!activeCategories.has(category) && category) {
      observations.push({
        id: `evolution-gap-${category}`,
        category: 'design',
        severity: 'low',
        scope: 'system',
        title: isZh ? `「${category}」领域目前没有活跃主线` : `No active season in ${category}`,
        message: isZh
          ? `你之前在「${category}」领域有过主线，但目前没有活跃的。如果这个领域仍然重要，可以考虑开启新主线。`
          : `You previously had activity in ${category}, but there is no active season there right now. Start a new one if the area still matters.`,
        recommendedAction: 'open_entity_editor',
        reasonCode: 'evolution_category_gap',
        createdAt: now,
        updatedAt: now,
      });
    }
  });

  return observations.slice(0, 30).map((observation) => {
    const previous = previousMap.get(observation.id);
    const changed = hasObservationChanged(previous, observation);
    return {
      ...observation,
      createdAt: previous?.createdAt || observation.createdAt || now,
      updatedAt: changed ? now : (previous?.updatedAt || observation.updatedAt || now),
    };
  });
}
