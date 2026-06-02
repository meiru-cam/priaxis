import styled from 'styled-components';
import type { Season } from '../../../types/task';
import { Badge } from '../../../components/ui';
import { formatShortDate } from '../../../lib/date-utils';
import { useTranslation } from '../../../lib/i18n/useTranslation';

interface Props {
  seasons: Season[];
  onEditSeason: (season: Season) => void;
}

const Section = styled.details`
  margin-top: 24px;

  &[open] summary::after {
    transform: rotate(180deg);
  }
`;

const Summary = styled.summary`
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  font-size: ${({ theme }) => theme.typography.sizes.base};
  font-weight: 600;
  color: ${({ theme }) => theme.colors.text.secondary};
  margin-bottom: 12px;
  list-style: none;

  &::-webkit-details-marker {
    display: none;
  }

  &::after {
    content: '▼';
    font-size: ${({ theme }) => theme.typography.sizes.sm};
    margin-left: auto;
    transition: transform 0.2s ease;
  }
`;

const Rows = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const Row = styled.button`
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  background: ${({ theme }) => theme.colors.bg.card};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: 10px;
  padding: 10px 12px;
  cursor: pointer;
  text-align: left;
  font: inherit;
  color: ${({ theme }) => theme.colors.text.primary};
  opacity: 0.7;
  transition: all 0.15s ease;

  &:hover {
    opacity: 1;
    transform: translateY(-1px);
    box-shadow: ${({ theme }) => theme.shadows.md};
  }
`;

const Emoji = styled.span`
  flex: 0 0 auto;
  font-size: ${({ theme }) => theme.typography.sizes.lg};
`;

const Name = styled.span`
  flex: 1 1 auto;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

export function LockedSeasonsSection({ seasons, onEditSeason }: Props) {
  const { t } = useTranslation();
  if (seasons.length === 0) return null;

  return (
    <Section>
      <Summary>🔒 {t('quest.status.locked')} ({seasons.length})</Summary>
      <Rows>
        {seasons.map((season) => (
          <Row key={season.id} type="button" onClick={() => onEditSeason(season)}>
            {season.emoji && <Emoji>{season.emoji}</Emoji>}
            <Name>{season.name}</Name>
            <Badge size="sm" variant="default">
              🔒 {formatShortDate(season.startDate)}
            </Badge>
          </Row>
        ))}
      </Rows>
    </Section>
  );
}
