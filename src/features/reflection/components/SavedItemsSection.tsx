import styled from 'styled-components';
import type { Review, ReflectionPeriod } from '../../../types/reflection';
import { useTranslation, type TranslationKey } from '../../../lib/i18n/useTranslation';

interface Props {
  period: ReflectionPeriod;
  reviews: Review[];
  /** Called when the user clicks a row. Receives the row's dateKey so the
   *  caller can re-open the ReviewModal at that period+dateKey. */
  onOpenItem?: (dateKey: string) => void;
}

const PAST_KEY: Record<ReflectionPeriod, TranslationKey> = {
  day: 'reflection.saved.past_week', // fallback (day pane not currently shown)
  week: 'reflection.saved.past_week',
  month: 'reflection.saved.past_month',
  quarter: 'reflection.saved.past_quarter',
  year: 'reflection.saved.past_year',
};

const Wrap = styled.div`
  margin-top: 16px;
  padding: 12px 14px;
  background: ${({ theme }) => theme.colors.bg.secondary};
  border: 1px dashed ${({ theme }) => theme.colors.border.secondary};
  border-radius: 10px;
`;
const Title = styled.div`
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-weight: ${({ theme }) => theme.typography.weights.semibold};
  line-height: 1;
  color: ${({ theme }) => theme.colors.text.tertiary};
  letter-spacing: 0.06em;
  text-transform: uppercase;
  margin-bottom: 10px;
`;
const Row = styled.button`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 0;
  width: 100%;
  text-align: left;
  border: none;
  border-top: 1px dashed ${({ theme }) => theme.colors.border.secondary};
  background: transparent;
  cursor: pointer;
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-weight: ${({ theme }) => theme.typography.weights.normal};
  line-height: 1.4;
  color: ${({ theme }) => theme.colors.text.secondary};
  transition: background-color 0.15s ease;
  border-radius: 4px;
  &:first-of-type {
    border-top: none;
    padding-top: 2px;
  }
  &:hover {
    background: rgba(255, 255, 255, 0.04);
  }
  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accent.purple};
    outline-offset: 2px;
  }
  & .date {
    font-family: ${({ theme }) => theme.typography.fontFamily};
    font-size: ${({ theme }) => theme.typography.sizes.xs};
    font-weight: ${({ theme }) => theme.typography.weights.medium};
    line-height: 1;
    color: ${({ theme }) => theme.colors.text.tertiary};
    min-width: 90px;
  }
  & .tag {
    font-family: ${({ theme }) => theme.typography.fontFamily};
    font-size: ${({ theme }) => theme.typography.sizes.xs};
    font-weight: ${({ theme }) => theme.typography.weights.semibold};
    line-height: 1;
    padding: 2px 7px;
    border-radius: 9999px;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  & .tag.review {
    background: rgba(133, 153, 0, 0.15);
    color: #5a6d00;
  }
  & .tag.draft {
    background: rgba(240, 168, 90, 0.18);
    color: #b07034;
  }
  & .text {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;
const Empty = styled.div`
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-weight: ${({ theme }) => theme.typography.weights.normal};
  font-style: italic;
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

export function SavedItemsSection({ period, reviews, onOpenItem }: Props) {
  const { t } = useTranslation();
  const entries = [...reviews]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 8);

  return (
    <Wrap>
      <Title>{t(PAST_KEY[period])}</Title>
      {entries.length === 0
        ? <Empty>{t('reflection.saved.empty')}</Empty>
        : entries.map((r) => (
            <Row
              key={r.id}
              type="button"
              onClick={() => onOpenItem?.(r.dateKey)}
              aria-label={t('reflection.saved.open_aria', { dateKey: r.dateKey })}
            >
              <span className="date">{r.dateKey}</span>
              <span className="tag review">{t('reflection.saved.tag_review')}</span>
              {r.isDraft && <span className="tag draft">{t('reflection.saved.tag_draft')}</span>}
              <span className="text">
                {r.successes[0]?.content ?? t('reflection.saved.empty_review')}
              </span>
            </Row>
          ))}
    </Wrap>
  );
}
