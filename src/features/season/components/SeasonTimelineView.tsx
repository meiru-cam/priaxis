import type { Season, MainQuest, Category } from '../../../types/task';
import { SeasonGrid } from './SeasonGrid';

interface SeasonTimelineViewProps {
  seasons: Season[];
  quests: MainQuest[];
  categories: Category[];
  onOpenQuest: (quest: MainQuest) => void;
  onAddQuest: (seasonId: string) => void;
  onEditSeason: (season: Season) => void;
  onCompleteSeason: (season: Season) => void;
  onDeleteSeason: (season: Season) => void;
  onChangeEmoji: (season: Season, emoji: string) => void;
}

export function SeasonTimelineView({
  seasons,
  quests,
  categories,
  onOpenQuest,
  onAddQuest,
  onEditSeason,
  onCompleteSeason,
  onDeleteSeason,
  onChangeEmoji,
}: SeasonTimelineViewProps) {
  return (
    <SeasonGrid
      seasons={seasons}
      quests={quests}
      categories={categories}
      onOpenQuest={onOpenQuest}
      onAddQuest={onAddQuest}
      onEditSeason={onEditSeason}
      onCompleteSeason={onCompleteSeason}
      onDeleteSeason={onDeleteSeason}
      onChangeEmoji={onChangeEmoji}
    />
  );
}
