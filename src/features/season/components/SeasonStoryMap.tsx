import styled from 'styled-components';
import type { Season, MainQuest, CustomTask } from '../../../types/task';
import { SeasonStoryLane } from './SeasonStoryLane';

interface Props {
  seasons: Season[];
  questsBySeason: Record<string, MainQuest[]>;
  linkedTasksByQuest: Record<string, CustomTask[]>;
}

const Stack = styled.div`
  display: flex;
  flex-direction: column;
  gap: 14px;
`;

const Empty = styled.div`
  padding: 60px 24px;
  text-align: center;
  color: ${({ theme }) => theme.colors.text.tertiary};
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.base};
  font-weight: ${({ theme }) => theme.typography.weights.normal};
  line-height: 1.4;
  border: 1px dashed ${({ theme }) => theme.colors.border.secondary};
  border-radius: 12px;
`;

export function SeasonStoryMap({ seasons, questsBySeason, linkedTasksByQuest }: Props) {
  if (seasons.length === 0) {
    return <Empty>No seasons match the current filter.</Empty>;
  }
  return (
    <Stack>
      {seasons.map((s) => (
        <SeasonStoryLane
          key={s.id}
          season={s}
          quests={questsBySeason[s.id] || []}
          linkedTasksByQuest={linkedTasksByQuest}
        />
      ))}
    </Stack>
  );
}
