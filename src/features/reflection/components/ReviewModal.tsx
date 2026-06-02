import { useEffect, useState, useCallback, useMemo } from 'react';
import styled from 'styled-components';
import { Modal, ConfirmModal } from '../../../components/ui';
import { useJournalStore } from '../../../stores/journal-store';
import { ReportCard } from './ReportCard';
import { generateReport } from '../../../services/reflection-service';
import type {
  Review,
  ReviewItem,
  PeriodReport,
  ReflectionSwitcherPeriod,
} from '../../../types/reflection';
import { useTranslation, type TranslationKey } from '../../../lib/i18n/useTranslation';

interface Props {
  isOpen: boolean;
  period: ReflectionSwitcherPeriod;
  dateKey: string;
  onClose: () => void;
}

const PERIOD_TITLE_KEY: Record<ReflectionSwitcherPeriod, TranslationKey> = {
  week: 'reflection.review_modal.week',
  month: 'reflection.review_modal.month',
  quarter: 'reflection.review_modal.quarter',
  year: 'reflection.review_modal.year',
};

const PERIOD_LABEL_KEY: Record<ReflectionSwitcherPeriod, TranslationKey> = {
  week: 'reflection.period.week',
  month: 'reflection.period.month',
  quarter: 'reflection.period.quarter',
  year: 'reflection.period.year',
};

// ─── Custom close button (24 px minimal, per Option C) ────────────────────────
const CloseBtn = styled.button`
  position: absolute;
  top: 12px;
  right: 12px;
  width: 24px;
  height: 24px;
  border-radius: 5px;
  background: transparent;
  border: 1px solid transparent;
  color: ${({ theme }) => theme.colors.text.tertiary};
  font-size: 20px;
  line-height: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  padding: 0;
  z-index: 10;
  transition: all 0.15s ease;
  &:hover {
    color: ${({ theme }) => theme.colors.text.primary};
    background: rgba(255, 255, 255, 0.06);
    border-color: ${({ theme }) => theme.colors.border.primary};
  }
`;

// ─── Custom header (solid left-aligned title + inline period switcher) ────────
const HeaderRow = styled.div`
  padding-right: 40px;
  margin-bottom: 12px;
`;

const TitleRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
`;

const Title = styled.h2`
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.xl};
  font-weight: ${({ theme }) => theme.typography.weights.semibold};
  color: ${({ theme }) => theme.colors.text.primary};
  margin: 0;
  line-height: 1.2;
  letter-spacing: -0.005em;
`;

const MetaRow = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

const MetaPill = styled.span`
  background: rgba(255, 255, 255, 0.05);
  padding: 2px 8px;
  border-radius: 4px;
  color: ${({ theme }) => theme.colors.text.secondary};
  font-family: ui-monospace, Menlo, monospace;
`;

// ─── 2-col grid ───────────────────────────────────────────────────────────────
const Grid = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 12px;
  margin-bottom: 14px;

  @media (max-width: 640px) {
    grid-template-columns: 1fr;
  }
`;

const Field = styled.div<{ $full?: boolean }>`
  display: flex;
  flex-direction: column;
  gap: 4px;
  ${({ $full }) => $full && 'grid-column: 1 / -1;'}
`;

const FieldLabel = styled.label`
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-weight: ${({ theme }) => theme.typography.weights.semibold};
  color: ${({ theme }) => theme.colors.accent.purple};
  letter-spacing: 0.04em;
  text-transform: uppercase;
  line-height: 1;
`;

const FieldTextarea = styled.textarea`
  width: 100%;
  min-height: 72px;
  padding: 8px 10px;
  background: ${({ theme }) => theme.colors.input.bg};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: 8px;
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: ${({ theme }) => theme.typography.weights.normal};
  line-height: 1.5;
  color: ${({ theme }) => theme.colors.text.primary};
  resize: vertical;
  box-sizing: border-box;
  outline: none;
  transition: border-color 0.15s ease;
  &:focus {
    border-color: ${({ theme }) => theme.colors.accent.purple};
  }
  &::placeholder {
    color: ${({ theme }) => theme.colors.text.tertiary};
  }
`;

// ─── Right-aligned footer (overrides Modal's centered default) ────────────────
const FooterRow = styled.div`
  display: flex;
  gap: 6px;
  justify-content: flex-end;
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid ${({ theme }) => theme.colors.border.secondary};
`;

const Btn = styled.button<{ $variant: 'ghost' | 'secondary' | 'primary' }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 32px;
  padding: 0 14px;
  border-radius: 6px;
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: ${({ theme }) => theme.typography.weights.medium};
  border: 1px solid transparent;
  cursor: pointer;
  transition: all 0.15s ease;
  white-space: nowrap;
  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
  ${({ $variant, theme }) => {
    switch ($variant) {
      case 'ghost':
        return `
          background: transparent;
          color: ${theme.colors.text.secondary};
          &:hover { color: ${theme.colors.text.primary}; background: rgba(255,255,255,0.05); }
        `;
      case 'secondary':
        return `
          background: rgba(255,255,255,0.06);
          border-color: ${theme.colors.border.primary};
          color: ${theme.colors.text.primary};
          &:hover { background: rgba(255,255,255,0.1); }
        `;
      case 'primary':
        return `
          background: linear-gradient(135deg, ${theme.colors.accent.purple}, ${theme.colors.accent.blue});
          color: ${theme.colors.text.inverse};
          &:hover { filter: brightness(1.08); }
        `;
    }
  }}
`;

function linesToItems(s: string): ReviewItem[] {
  return s
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => ({ content: l }));
}

function itemsToLines(items: ReviewItem[] | undefined): string {
  return (items ?? []).map((i) => i.content).join('\n');
}

function formatSavedAt(updatedAt: string | undefined): string {
  if (!updatedAt) return '';
  const date = new Date(updatedAt);
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function ReviewModal({ isOpen, period, dateKey, onClose }: Props) {
  const { t } = useTranslation();
  const reports = useJournalStore((s) => s.reports[period]);
  const reviews = useJournalStore((s) => s.reviews[period]);
  const saveReview = useJournalStore((s) => s.saveReview);
  const setState = useJournalStore.setState;

  const existing = reviews.find((r) => r.dateKey === dateKey);
  const existingReport = reports.find((r) => r.dateKey === dateKey);

  const [successes, setSuccesses] = useState(itemsToLines(existing?.successes));
  const [gratitude, setGratitude] = useState(itemsToLines(existing?.gratitude));
  const [adventures, setAdventures] = useState(itemsToLines(existing?.adventures));
  const [excitements, setExcitements] = useState(itemsToLines(existing?.excitements));
  const [affirmation, setAffirmation] = useState(existing?.affirmation ?? '');
  const [showUnsavedGuard, setShowUnsavedGuard] = useState(false);

  const isDirty = useMemo(() => {
    const base = {
      successes: itemsToLines(existing?.successes),
      gratitude: itemsToLines(existing?.gratitude),
      adventures: itemsToLines(existing?.adventures),
      excitements: itemsToLines(existing?.excitements),
      affirmation: existing?.affirmation ?? '',
    };
    return (
      successes !== base.successes ||
      gratitude !== base.gratitude ||
      adventures !== base.adventures ||
      excitements !== base.excitements ||
      affirmation !== base.affirmation
    );
  }, [successes, gratitude, adventures, excitements, affirmation, existing]);

  const handleRegenerate = useCallback(async () => {
    const report = await generateReport(period, dateKey);
    setState((s) => {
      const others = s.reports[period].filter((r) => r.dateKey !== dateKey);
      return { ...s, reports: { ...s.reports, [period]: [report, ...others] } };
    });
  }, [period, dateKey, setState]);

  const performSave = useCallback(
    (asDraft: boolean) => {
      const now = new Date().toISOString();
      const review: Review = {
        id: existing?.id ?? `rev-${period}-${dateKey}`,
        period,
        dateKey,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        successes: linesToItems(successes),
        gratitude: linesToItems(gratitude),
        adventures: linesToItems(adventures),
        excitements: linesToItems(excitements),
        affirmation: affirmation || undefined,
        isDraft: asDraft || undefined,
      };
      saveReview(review);
      onClose();
    },
    [existing, period, dateKey, successes, gratitude, adventures, excitements, affirmation, saveReview, onClose],
  );

  const handleSave = useCallback(() => performSave(false), [performSave]);
  const handleSaveDraft = useCallback(() => performSave(true), [performSave]);

  const handleCloseRequest = useCallback(() => {
    if (isDirty) setShowUnsavedGuard(true);
    else onClose();
  }, [isDirty, onClose]);

  const handleDiscard = useCallback(() => {
    setShowUnsavedGuard(false);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        handleSave();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isOpen, handleSave]);

  const savedAt = existing?.updatedAt ? formatSavedAt(existing.updatedAt) : '';
  const isDraftSaved = existing?.isDraft === true;

  return (
    <>
      <Modal
        isOpen={isOpen && !showUnsavedGuard}
        onClose={handleCloseRequest}
        size="lg"
        showCloseButton={false}
        closeOnOverlayClick={false}
      >
        <CloseBtn onClick={handleCloseRequest} aria-label={t('common.cancel')}>×</CloseBtn>

        <HeaderRow>
          <TitleRow>
            <Title>{t(PERIOD_TITLE_KEY[period])}</Title>
          </TitleRow>
          <MetaRow>
            <MetaPill>{dateKey}</MetaPill>
            {savedAt && (
              <span>
                {isDraftSaved
                  ? `${t('reflection.review.save_draft')} · ${savedAt}`
                  : `${t('reflection.review.save')} · ${savedAt}`}
              </span>
            )}
          </MetaRow>
        </HeaderRow>

        <ReportCard
          report={existingReport as PeriodReport | undefined}
          onRegenerate={handleRegenerate}
        />

        <Grid>
          <Field>
            <FieldLabel htmlFor="rm-successes">{t('reflection.review.successes')}</FieldLabel>
            <FieldTextarea
              id="rm-successes"
              value={successes}
              onChange={(e) => setSuccesses(e.target.value)}
              placeholder={t('reflection.review.successes_placeholder', {
                period: t(PERIOD_LABEL_KEY[period]).toLowerCase(),
              })}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="rm-gratitude">{t('reflection.review.gratitude')}</FieldLabel>
            <FieldTextarea
              id="rm-gratitude"
              value={gratitude}
              onChange={(e) => setGratitude(e.target.value)}
              placeholder={t('reflection.review.gratitude_placeholder')}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="rm-adventures">{t('reflection.review.adventures')}</FieldLabel>
            <FieldTextarea
              id="rm-adventures"
              value={adventures}
              onChange={(e) => setAdventures(e.target.value)}
              placeholder={t('reflection.review.adventures_placeholder')}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="rm-excitements">{t('reflection.review.excitements')}</FieldLabel>
            <FieldTextarea
              id="rm-excitements"
              value={excitements}
              onChange={(e) => setExcitements(e.target.value)}
              placeholder={t('reflection.review.excitements_placeholder')}
            />
          </Field>
          <Field $full>
            <FieldLabel htmlFor="rm-affirmation">{t('reflection.review.affirmation')}</FieldLabel>
            <FieldTextarea
              id="rm-affirmation"
              value={affirmation}
              onChange={(e) => setAffirmation(e.target.value)}
              placeholder={t('reflection.review.affirmation_placeholder')}
              rows={2}
              style={{ minHeight: 56 }}
            />
          </Field>
        </Grid>

        <FooterRow>
          <Btn type="button" $variant="ghost" onClick={handleCloseRequest}>
            {t('common.cancel')}
          </Btn>
          <Btn type="button" $variant="secondary" onClick={handleSaveDraft} disabled={!isDirty}>
            {t('reflection.review.save_draft')}
          </Btn>
          <Btn type="button" $variant="primary" onClick={handleSave}>
            {t('reflection.review.save')} · ⌘↵
          </Btn>
        </FooterRow>
      </Modal>

      <ConfirmModal
        isOpen={showUnsavedGuard}
        onClose={() => setShowUnsavedGuard(false)}
        onConfirm={handleDiscard}
        title={t('reflection.review.unsaved_title')}
        message={t('reflection.review.unsaved_message')}
        confirmText={t('reflection.review.discard')}
        cancelText={t('common.cancel')}
        variant="danger"
      />
    </>
  );
}
