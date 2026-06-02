import { useState, useCallback } from 'react';
import styled from 'styled-components';
import { useSearchParams } from 'react-router-dom';
import { PeriodSwitcher } from './components/PeriodSwitcher';
import { ReviewModal } from './components/ReviewModal';
import { SavedItemsSection } from './components/SavedItemsSection';
import { WeekPane } from './panes/WeekPane';
import { MonthPane } from './panes/MonthPane';
import { QuarterPane } from './panes/QuarterPane';
import { YearPane } from './panes/YearPane';
import { DailySuccessModal } from '../daily/components/DailySuccessModal';
import { dateKeyFor, prevDateKey, nextDateKey } from '../../lib/reflection-period';
import { useJournalStore } from '../../stores/journal-store';
import { useTranslation, type TranslationKey } from '../../lib/i18n/useTranslation';

const Container = styled.div`
  max-width: 1400px;
  margin: 0 auto;
  padding-bottom: 80px;
`;

const Header = styled.div`
  margin-bottom: 16px;

  & h2 {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: ${({ theme }) => theme.typography.sizes['2xl']};
    color: ${({ theme }) => theme.colors.text.primary};
    margin: 0 0 6px;
  }

  & .sub {
    color: ${({ theme }) => theme.colors.text.tertiary};
    font-family: ${({ theme }) => theme.typography.fontFamily};
    font-size: ${({ theme }) => theme.typography.sizes.sm};
    font-weight: ${({ theme }) => theme.typography.weights.normal};
    line-height: 1.5;
    margin: 0;
    max-width: 70ch;
  }
`;

const PeriodRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 18px;
  gap: 12px;
  flex-wrap: wrap;
`;

const WriteReviewBtn = styled.button`
  padding: 8px 14px;
  border: none;
  border-radius: 8px;
  background: ${({ theme }) => theme.colors.accent.purple};
  color: ${({ theme }) => theme.colors.text.inverse};
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: ${({ theme }) => theme.typography.weights.semibold};
  line-height: 1;
  cursor: pointer;

  &:hover {
    filter: brightness(1.05);
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accent.purple};
    outline-offset: 2px;
  }
`;

type Period = 'week' | 'month' | 'quarter' | 'year';

const WRITE_REVIEW_KEY: Record<Period, TranslationKey> = {
  week: 'reflection.write_review.week',
  month: 'reflection.write_review.month',
  quarter: 'reflection.write_review.quarter',
  year: 'reflection.write_review.year',
};

function isPeriod(s: string | null): s is Period {
  return s === 'week' || s === 'month' || s === 'quarter' || s === 'year';
}

/**
 * Parse a 'YYYY-MM-DD' dateKey into a local-time Date. We use local midnight
 * (not UTC) because `DailySuccessModal` interprets `date` via local-time
 * helpers (`toLocalDateKey`) — passing a UTC midnight in a negative-offset
 * timezone would shift the day back by one.
 */
function dayKeyToLocalDate(dayKey: string): Date {
  const [y, m, d] = dayKey.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function ReflectionPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const periodParam = params.get('period');
  const period: Period = isPeriod(periodParam) ? periodParam : 'week';

  const [weekKey, setWeekKey] = useState<string>(() => dateKeyFor('week', new Date()));
  const [monthKey] = useState<string>(() => dateKeyFor('month', new Date()));
  const [quarterKey] = useState<string>(() => dateKeyFor('quarter', new Date()));
  const [yearKey] = useState<string>(() => dateKeyFor('year', new Date()));
  const [dailyModalDate, setDailyModalDate] = useState<string | null>(null);
  const [reviewModalDateKey, setReviewModalDateKey] = useState<string | null>(null);

  const reviews = useJournalStore((s) => s.reviews[period]);

  const dateKey =
    period === 'week'
      ? weekKey
      : period === 'month'
        ? monthKey
        : period === 'quarter'
          ? quarterKey
          : yearKey;

  const handlePrev = useCallback(() => {
    setWeekKey((k) => prevDateKey('week', k));
  }, []);
  const handleNext = useCallback(() => {
    setWeekKey((k) => nextDateKey('week', k));
  }, []);
  const handleDayClick = useCallback((dayKey: string) => {
    setDailyModalDate(dayKey);
  }, []);
  const handleModalClose = useCallback(() => setDailyModalDate(null), []);
  const handleReviewModalClose = useCallback(() => setReviewModalDateKey(null), []);
  const handleOpenReviewModal = useCallback(() => setReviewModalDateKey(dateKey), [dateKey]);
  const handleOpenSavedItem = useCallback(
    (savedDateKey: string) => setReviewModalDateKey(savedDateKey),
    [],
  );

  return (
    <Container>
      <Header>
        <h2>📊 {t('reflection.page.title')}</h2>
        <p className="sub">{t('reflection.page.subtitle')}</p>
      </Header>
      <PeriodRow>
        <PeriodSwitcher />
        <WriteReviewBtn type="button" onClick={handleOpenReviewModal}>
          {t(WRITE_REVIEW_KEY[period])}
        </WriteReviewBtn>
      </PeriodRow>

      {period === 'week' && (
        <WeekPane
          dateKey={weekKey}
          onPrev={handlePrev}
          onNext={handleNext}
          onDayTileClick={handleDayClick}
        />
      )}
      {period === 'month' && (
        <MonthPane dateKey={monthKey} />
      )}
      {period === 'quarter' && (
        <QuarterPane dateKey={quarterKey} />
      )}
      {period === 'year' && (
        <YearPane dateKey={yearKey} />
      )}

      <SavedItemsSection
        period={period}
        reviews={reviews}
        onOpenItem={handleOpenSavedItem}
      />

      {dailyModalDate && (
        <DailySuccessModal
          isOpen
          onClose={handleModalClose}
          date={dayKeyToLocalDate(dailyModalDate)}
        />
      )}

      {reviewModalDateKey && (
        <ReviewModal
          key={`${period}-${reviewModalDateKey}`}
          isOpen
          period={period}
          dateKey={reviewModalDateKey}
          onClose={handleReviewModalClose}
        />
      )}
    </Container>
  );
}

export default ReflectionPage;
