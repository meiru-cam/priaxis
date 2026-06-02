import type {
  CustomTask, MainQuest, Season, Category, ArchivedTask, Habit, RewardSticker,
} from './task';
import type { GameEvent } from './event';
import type {
  PersonalSkillsState, BeliefSystemConfig, LoreProfile, DailyCompletionSnapshot,
  RestartWindowConfig, RestartExecutionLog, SeasonArchivePack, SeasonLineage,
} from './game-data';
import type { DailyThresholds } from '../lib/daily-reward-threshold';

export interface AppState {
  entities: {
    tasks: CustomTask[];
    quests: MainQuest[];
    // The live working set, mapped 1:1 from the old flat `activeSeasons`. This is
    // a MIXED-status list (active + completed + archived + available) — `updateSeason`
    // flips status in place without moving seasons out. So `selectActiveSeasons` returns
    // this whole array verbatim; it does NOT filter to status==='active' (O1, v23b Task 9).
    seasons: Season[];
    categories: Category[];
  };
  archive: {
    tasks: ArchivedTask[];
    quests: MainQuest[];
    habits: Habit[];
    // Mapped from the old flat `seasonHistory` (distinct from the entities.seasons
    // working set). selectSeasonHistory reads here; selectAllSeasons concatenates both.
    seasons: Season[];
  };
  recurring: {
    habits: Habit[];
  };
  seasonRestart: {
    windows: RestartWindowConfig[];
    log: RestartExecutionLog[];
    archivePacks: SeasonArchivePack[];
    lineage: SeasonLineage[];
  };
  profile: {
    skills: PersonalSkillsState;
    beliefs: BeliefSystemConfig;
    lore: LoreProfile;
  };
  execution: {
    events: GameEvent[];
    dailySnapshots: Record<string, DailyCompletionSnapshot>;
  };
  rewards: {
    pool: RewardSticker[];
    dailyText: string;
    lastDailyDate?: string;
    dailyThresholds: DailyThresholds;
  };
  system: {
    lastReset: string;
    version: number;
  };
}
