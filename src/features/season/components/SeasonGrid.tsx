import { useMemo } from 'react';
import styled, { useTheme } from 'styled-components';
import type { Season, MainQuest, Category } from '../../../types/task';
import { getCategoryColor } from '../../../lib/category-colors';
import { SeasonCard } from './SeasonCard';

interface SeasonGridProps {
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

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;

  @media (max-width: 900px) { grid-template-columns: repeat(2, 1fr); }
  @media (max-width: 600px) { grid-template-columns: 1fr; }
`;

const EmptyState = styled.div`
  text-align: center;
  padding: 40px 20px;
  color: ${({ theme }) => theme.colors.text.tertiary};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
`;

export function SeasonGrid({
  seasons,
  quests,
  categories,
  onOpenQuest,
  onAddQuest,
  onEditSeason,
  onCompleteSeason,
  onDeleteSeason,
  onChangeEmoji,
}: SeasonGridProps) {
  const theme = useTheme();

  const questsBySeasonId = useMemo(() => {
    const map = new Map<string, MainQuest[]>();
    for (const q of quests) {
      if (!q.seasonId) continue;
      const list = map.get(q.seasonId);
      if (list) list.push(q);
      else map.set(q.seasonId, [q]);
    }
    return map;
  }, [quests]);

  const categoryByValue = useMemo(() => {
    const m = new Map<string, Category>();
    for (const c of categories) m.set(c.id, c);
    return m;
  }, [categories]);

  if (seasons.length === 0) {
    return <EmptyState>No seasons yet. Use /plan season in Claude Code to create one.</EmptyState>;
  }

  return (
    <Grid>
      {seasons.map((season) => {
        const firstValue = season.values[0];
        const def = categoryByValue.get(firstValue);
        const color = getCategoryColor(theme, firstValue);
        const label = def?.nameEn ?? firstValue;
        const seasonQuests = questsBySeasonId.get(season.id) ?? [];
        return (
          <SeasonCard
            key={season.id}
            season={season}
            quests={seasonQuests}
            categoryColor={color}
            categoryLabel={label}
            onOpenQuest={onOpenQuest}
            onAddQuest={onAddQuest}
            onEditSeason={onEditSeason}
            onCompleteSeason={onCompleteSeason}
            onDeleteSeason={onDeleteSeason}
            onChangeEmoji={onChangeEmoji}
          />
        );
      })}
    </Grid>
  );
}
