import styled, { css } from 'styled-components';
import type { Review } from '../../../types/reflection';
import { useTranslation, type TranslationKey } from '../../../lib/i18n/useTranslation';
import type { Mood } from '../../../types/mood';

interface DayTileProps {
  dateKey: string; // YYYY-MM-DD
  dayLabel: string; // 'Mon'
  dayNum: number;   // 4
  isToday?: boolean;
  isWeekend?: boolean;
  tasksDoneCount: number;
  /** Actual completed pomodoros for this day. Use null when unknown (e.g.
   *  historical days before per-pomo history was tracked). The previous
   *  focusMinutes/25 fallback was deceptive — it estimated pomos from
   *  effort/logged time and could show 70+ for a 3-task day. */
  pomodoros: number | null;
  review?: Review;
  onClick: () => void;
}

const MOOD_COLORS: Record<Mood, { bg: string; fg: string; labelKey: TranslationKey }> = {
  amazing: { bg: '#16a34a', fg: '#ffffff', labelKey: 'reflection.day.mood.amazing' },
  cool:    { bg: '#65a30d', fg: '#ffffff', labelKey: 'reflection.day.mood.cool'    },
  great:   { bg: '#ca8a04', fg: '#ffffff', labelKey: 'reflection.day.mood.great'   },
  happy:   { bg: '#0d9488', fg: '#ffffff', labelKey: 'reflection.day.mood.happy'   },
  pleased: { bg: '#2563eb', fg: '#ffffff', labelKey: 'reflection.day.mood.pleased' },
};

const Tile = styled.button<{ $isToday: boolean; $isWeekend: boolean }>`
  display: flex;
  flex-direction: column;
  align-items: stretch;
  text-align: left;
  gap: 6px;
  padding: 10px 10px 8px;
  min-height: 130px;
  background: ${({ theme, $isWeekend }) =>
    $isWeekend ? theme.colors.bg.tertiary : theme.colors.bg.card};
  border: 1px solid
    ${({ theme, $isToday }) => ($isToday ? theme.colors.accent.purple : theme.colors.border.primary)};
  border-radius: 10px;
  font-family: ${({ theme }) => theme.typography.fontFamily};
  color: ${({ theme }) => theme.colors.text.primary};
  cursor: pointer;
  transition: transform 0.12s ease, box-shadow 0.12s ease, border-color 0.12s ease;

  ${({ $isToday, theme }) =>
    $isToday &&
    css`
      box-shadow: 0 0 0 1px ${theme.colors.accent.purple};
    `}

  &:hover {
    transform: translateY(-1px);
    border-color: ${({ theme }) => theme.colors.accent.purple};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accent.purple};
    outline-offset: 2px;
  }
`;

const Header = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;

  & .day {
    font-size: ${({ theme }) => theme.typography.sizes.xs};
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: ${({ theme }) => theme.colors.text.tertiary};
  }

  & .num {
    font-weight: 700;
    font-size: ${({ theme }) => theme.typography.sizes.lg};
    line-height: 1;
    color: ${({ theme }) => theme.colors.text.primary};
  }
`;

const TodayBadge = styled.span`
  display: inline-block;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  letter-spacing: 0.06em;
  text-transform: uppercase;
  padding: 1px 6px;
  border-radius: 999px;
  background: ${({ theme }) => theme.colors.accent.purple};
  color: ${({ theme }) => theme.colors.text.inverse};
`;

const MoodPill = styled.span<{ $bg: string; $fg: string }>`
  align-self: flex-start;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  padding: 2px 7px;
  border-radius: 999px;
  background: ${({ $bg }) => $bg};
  color: ${({ $fg }) => $fg};
`;

const Wins = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1;

  & li {
    font-size: ${({ theme }) => theme.typography.sizes.xs};
    line-height: 1.3;
    color: ${({ theme }) => theme.colors.text.secondary};
    /* One compact line per point (content is hard-capped to 30 chars in JS);
       nowrap + ellipsis guards against still-too-wide text on narrow tiles. */
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
`;

const Empty = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
  font-style: italic;
  flex: 1;
`;

const Footer = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
  padding-top: 4px;
  border-top: 1px dashed ${({ theme }) => theme.colors.border.secondary};
`;

export function DayTile({
  dateKey,
  dayLabel,
  dayNum,
  isToday = false,
  isWeekend = false,
  tasksDoneCount,
  pomodoros,
  review,
  onClick,
}: DayTileProps) {
  const { t } = useTranslation();
  const mood = review?.mood;
  const pickContent = (items: Review['successes'] | undefined): string[] =>
    (items ?? [])
      .map((s) => s.content?.trim())
      .filter((s): s is string => !!s);
  // Prefer the Successes section, but if the user only filled in gratitude /
  // adventures / excitements, fall back to those so the tile reflects that the
  // day was reviewed instead of misleadingly showing "no entry".
  const successes = pickContent(review?.successes);
  // Show every point (not just the first 3), each capped to 30 chars on one
  // line so the tile surfaces more of the review without growing unbounded.
  const wins = (
    successes.length > 0
      ? successes
      : [
          ...pickContent(review?.gratitude),
          ...pickContent(review?.adventures),
          ...pickContent(review?.excitements),
        ]
  ).map((w) => (w.length > 30 ? `${w.slice(0, 30).trimEnd()}…` : w));

  return (
    <Tile
      type="button"
      onClick={onClick}
      $isToday={isToday}
      $isWeekend={isWeekend}
      data-testid={`day-tile-${dateKey}`}
      aria-label={`${dayLabel} ${dayNum}, ${tasksDoneCount} ${t('reflection.day.tasks_done_suffix')}`}
    >
      <Header>
        <div>
          <span className="day">{dayLabel}</span>{' '}
          <span className="num">{dayNum}</span>
        </div>
        {isToday && <TodayBadge>{t('reflection.day.today')}</TodayBadge>}
      </Header>

      {mood && (
        <MoodPill $bg={MOOD_COLORS[mood].bg} $fg={MOOD_COLORS[mood].fg}>
          {t(MOOD_COLORS[mood].labelKey)}
        </MoodPill>
      )}

      {wins.length > 0 ? (
        <Wins>
          {wins.map((w, i) => (
            <li key={i}>{w}</li>
          ))}
        </Wins>
      ) : (
        <Empty>{t('reflection.day.no_entry')}</Empty>
      )}

      <Footer>
        <span>{tasksDoneCount} {t('reflection.day.tasks_done_suffix')}</span>
        {pomodoros !== null && pomodoros > 0 && <span>🍅 {pomodoros}</span>}
      </Footer>
    </Tile>
  );
}

export default DayTile;
