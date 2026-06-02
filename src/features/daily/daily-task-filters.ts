import { getEffectiveQuestStatus } from '../../lib/hierarchy-status';
import type { CustomTask, MainQuest, Season } from '../../types/task';

export function getPausedQuestIds(quests: MainQuest[], seasons: Season[]): Set<string> {
  return new Set(
    quests
      .filter((quest) => getEffectiveQuestStatus(quest, seasons) === 'paused')
      .map((quest) => quest.id)
  );
}

export function isDailyEligibleTask(task: CustomTask, pausedQuestIds: Set<string>): boolean {
  if ((task.status as string) === 'abandoned') return false;
  const linkedQuestId = task.linkedMainQuestId || task.linkedQuestId;
  return !linkedQuestId || !pausedQuestIds.has(linkedQuestId);
}
