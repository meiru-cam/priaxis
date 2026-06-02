import { describe, it, expect } from 'vitest';
import { createTestGameStore } from '../helpers/create-test-store';
import {
  selectTasks, selectArchivedTasks, selectQuests, selectArchivedQuests,
  selectActiveSeasons, selectSeasonHistory, selectAllSeasons, selectCategories,
  selectHabits, selectArchivedHabits, selectRewardPool, selectDailyRewardText,
  selectLastDailyRewardDate, selectEvents, selectDailySnapshots,
  selectRestartWindows, selectRestartLog, selectSeasonArchivePacks, selectSeasonLineage,
  selectPersonalSkills, selectBeliefSystem, selectLoreProfile, selectLastReset,
} from '../../stores/selectors';

describe('store selectors (nested seam)', () => {
  it('return the corresponding nested field', () => {
    const { store } = createTestGameStore({ persist: false });
    const s = store.getState();
    expect(selectTasks(s)).toBe(s.entities.tasks);
    expect(selectArchivedTasks(s)).toBe(s.archive.tasks);
    expect(selectQuests(s)).toBe(s.entities.quests);
    expect(selectArchivedQuests(s)).toBe(s.archive.quests);
    expect(selectActiveSeasons(s)).toBe(s.entities.seasons);
    expect(selectSeasonHistory(s)).toBe(s.archive.seasons);
    expect(selectAllSeasons(s)).toEqual([...s.entities.seasons, ...s.archive.seasons]);
    expect(selectCategories(s)).toBe(s.entities.categories);
    expect(selectHabits(s)).toBe(s.recurring.habits);
    expect(selectArchivedHabits(s)).toBe(s.archive.habits);
    expect(selectRewardPool(s)).toBe(s.rewards.pool);
    expect(selectDailyRewardText(s)).toBe(s.rewards.dailyText);
    expect(selectLastDailyRewardDate(s)).toBe(s.rewards.lastDailyDate);
    expect(selectEvents(s)).toBe(s.execution.events);
    expect(selectDailySnapshots(s)).toBe(s.execution.dailySnapshots);
    expect(selectRestartWindows(s)).toBe(s.seasonRestart.windows);
    expect(selectRestartLog(s)).toBe(s.seasonRestart.log);
    expect(selectSeasonArchivePacks(s)).toBe(s.seasonRestart.archivePacks);
    expect(selectSeasonLineage(s)).toBe(s.seasonRestart.lineage);
    expect(selectPersonalSkills(s)).toBe(s.profile.skills);
    expect(selectBeliefSystem(s)).toBe(s.profile.beliefs);
    expect(selectLoreProfile(s)).toBe(s.profile.lore);
    expect(selectLastReset(s)).toBe(s.system.lastReset);
  });
});
