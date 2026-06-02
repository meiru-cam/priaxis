import { useGameStore } from '../stores/game-store';
import { selectTasks, selectQuests, selectActiveSeasons } from '../stores/selectors';
import { usePlannerStore } from '../stores/planner-store';
import type { CustomTask, MainQuest, Season } from '../types/task';
import type { DesignHealthMetrics, HealthMetrics, PlannerEvent } from '../types/planner';

export interface PlanningSnapshot {
  generatedAt: string;
  healthMetrics: HealthMetrics;
  designHealth: DesignHealthMetrics;
  activeSeasons: Season[];
  activeQuests: MainQuest[];
  activeOrPausedQuests: MainQuest[];
  pendingTasks: CustomTask[];
  overdueTasks: CustomTask[];
  overdueQuests: MainQuest[];
  recentEvents: PlannerEvent[];
  currentInterventionType: string | null;
}

interface BuildPlanningSnapshotParams {
  metrics: HealthMetrics;
  designHealth: DesignHealthMetrics;
}

export function buildPlanningSnapshot(params: BuildPlanningSnapshotParams): PlanningSnapshot {
  const gameState = useGameStore.getState();
  const plannerState = usePlannerStore.getState();
  const now = new Date();

  const allTasks = selectTasks(gameState) || [];
  const allSeasons = selectActiveSeasons(gameState);
  const allQuests = selectQuests(gameState);

  const activeSeasons = allSeasons.filter((season) => season.status !== 'archived' && season.status !== 'completed');
  const activeQuests = allQuests.filter((quest) => quest.status === 'active');
  const activeOrPausedQuests = allQuests.filter((quest) => quest.status === 'active' || quest.status === 'paused');
  const pendingTasks = allTasks.filter((task) => !task.completed && task.status !== 'completed');
  const overdueTasks = pendingTasks.filter((task) => task.deadline && new Date(task.deadline) < now);
  const overdueQuests = activeQuests.filter((quest) => quest.deadline && new Date(quest.deadline) < now);

  return {
    generatedAt: now.toISOString(),
    healthMetrics: params.metrics,
    designHealth: params.designHealth,
    activeSeasons,
    activeQuests,
    activeOrPausedQuests,
    pendingTasks,
    overdueTasks,
    overdueQuests,
    recentEvents: plannerState.eventStream.slice(0, 200),
    currentInterventionType: plannerState.currentIntervention?.triggerType || null,
  };
}
