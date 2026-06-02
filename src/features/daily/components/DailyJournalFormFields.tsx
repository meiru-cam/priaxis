/**
 * DailyJournalFormFields — Controlled form body shared by:
 *   - DailySuccessModal (manual click-to-write)
 *   - DailyReviewDraftModal (AI draft review)
 *
 * Both modals own state and pass it in so the field shape never drifts.
 */

import { useEffect } from 'react';
import styled from 'styled-components';
import { MODAL_DESIGN_TOKENS } from '../../../styles/modalFormTokens';
import type { DailySuccessEntry, GratitudeItem, AdventureItem } from '../../../types/journal';
import { DEFAULT_MOOD } from '../../../types/mood';
import { useTranslation } from '../../../lib/i18n/useTranslation';
import { JournalCardGrid } from './JournalCardGrid';
import { useDailyAffirmation } from '../hooks/useDailyAffirmation';

// ==================== State Shape ====================

export type SuccessItem = {
  content: string;
  category?: DailySuccessEntry['successes'][0]['category'];
};

export interface DailyJournalFormState {
  successes: SuccessItem[];      // length 3
  gratitudes: GratitudeItem[];   // length 3
  adventures: AdventureItem[];   // length 3
  excitements: AdventureItem[];  // length 3
  affirmation: string;           // auto-populated from useDailyAffirmation
  mood: DailySuccessEntry['mood'];
  moodNote: string;
}

// eslint-disable-next-line react-refresh/only-export-components
export const emptyDailyJournalState = (): DailyJournalFormState => ({
  successes: [{ content: '' }, { content: '' }, { content: '' }],
  gratitudes: [{ content: '' }, { content: '' }, { content: '' }],
  adventures: [{ content: '' }, { content: '' }, { content: '' }],
  excitements: [{ content: '' }, { content: '' }, { content: '' }],
  affirmation: '',
  mood: DEFAULT_MOOD,
  moodNote: '',
});

// ==================== Styled ====================

const ColumnsRow = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr 1fr 1fr;
  gap: 10px;
  margin-bottom: 12px;

  @media (max-width: 900px) {
    grid-template-columns: 1fr 1fr;
  }

  @media (max-width: 600px) {
    grid-template-columns: 1fr;
  }
`;

const ExtrasRow = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 7px 10px;
  border-left: 3px solid ${({ theme }) => theme.colors.accent.primary};
  background: ${({ theme }) => theme.colors.quote.bg};
  border-radius: 0 ${MODAL_DESIGN_TOKENS.field.controlRadius} ${MODAL_DESIGN_TOKENS.field.controlRadius} 0;

  @media (max-width: 600px) {
    flex-wrap: wrap;
  }
`;

const AffirmationInline = styled.div`
  flex: 1;
  min-width: 0;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-style: italic;
  color: ${({ theme }) => theme.colors.text.primary};
  line-height: 1.4;
`;

const AffirmationMetaInline = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
  font-style: normal;
  margin-left: 6px;
  white-space: nowrap;
`;

const AffirmationStatus = styled.span`
  flex: 1;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-style: italic;
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

const MoodEmojiRow = styled.div`
  display: flex;
  gap: 4px;
  flex-shrink: 0;
`;

const MoodEmojiButton = styled.button<{ $selected: boolean }>`
  border: none;
  background: transparent;
  font-size: ${({ theme }) => theme.typography.sizes.lg};
  padding: 2px 4px;
  cursor: pointer;
  opacity: ${({ $selected }) => ($selected ? 1 : 0.45)};
  transform: ${({ $selected }) => ($selected ? 'scale(1.18)' : 'scale(1)')};
  transition: opacity 0.15s, transform 0.15s;

  &:hover { opacity: 1; }
  &:focus-visible { outline: 1.5px solid ${({ theme }) => theme.colors.accent.primary}; border-radius: 4px; }
`;

// ==================== Component ====================

interface Props {
  value: DailyJournalFormState;
  onChange: (next: DailyJournalFormState) => void;
  /** When true, marks the AI-prefilled fields with an "AI" tag. */
  aiPrefill?: { successes?: boolean; mood?: boolean };
  /** YYYY-MM-DD of the entry being edited. When unset or equal to today, the live Louise Hay quote auto-fills the affirmation; otherwise the stored quote is shown. */
  targetDate?: string;
}

function localDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatShortDate(key: string, language: string): string {
  return new Date(key + 'T00:00:00').toLocaleDateString(
    language === 'zh' ? 'zh-CN' : 'en-US',
    { month: 'short', day: 'numeric' },
  );
}

export function DailyJournalFormFields({ value, onChange, aiPrefill, targetDate }: Props) {
  const { t, language } = useTranslation();
  const isToday = !targetDate || targetDate === localDateKey(new Date());
  const affirmation = useDailyAffirmation(isToday ? undefined : targetDate);

  // Auto-populate today's fetched quote into the form so it gets persisted on save.
  // Only fires when value.affirmation is empty so we never clobber a saved entry or
  // a user edit. value.affirmation is intentionally excluded from deps — once the
  // fetch resolves and we write it once, later edits to the field shouldn't re-fire.
  //
  // We deliberately skip fromFallback quotes: before louisehay.com rotates to
  // today's quote (the 00:00→~10:00 local gap), the bridge serves a stand-in
  // past entry. Persisting that would freeze a stale quote into today's entry
  // — once stored, value.affirmation wins forever and never upgrades to the
  // genuine same-day quote. Leaving the field empty keeps it live so it
  // auto-fills the moment the real quote lands.
  useEffect(() => {
    if (!isToday) return;
    if (affirmation.data?.text && !affirmation.data.fromFallback && !value.affirmation) {
      onChange({ ...value, affirmation: affirmation.data.text });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [affirmation.data?.text, affirmation.data?.fromFallback, isToday]);

  const moods: { value: DailySuccessEntry['mood']; emoji: string; label: string }[] = [
    { value: 'amazing', emoji: '🤩', label: t('planner.daily_success.mood_amazing') },
    { value: 'cool', emoji: '😎', label: t('planner.daily_success.mood_cool') },
    { value: 'great', emoji: '😄', label: t('planner.daily_success.mood_great') },
    { value: 'happy', emoji: '😁', label: t('planner.daily_success.mood_happy') },
    { value: 'pleased', emoji: '😊', label: t('planner.daily_success.mood_pleased') },
  ];

  const renderAffirmationMeta = () => {
    if (!affirmation.data) return null;
    const { source, fromFallback, originalDate } = affirmation.data;
    if (source === 'seed') return t('daily.success_modal.affirmation_meta_seed');
    if (fromFallback && originalDate) {
      return t('daily.success_modal.affirmation_meta_fallback', { date: originalDate });
    }
    return t('daily.success_modal.affirmation_meta_today');
  };

  const metaText = renderAffirmationMeta();

  return (
    <>
      <ColumnsRow>
        <JournalCardGrid
          title={t('planner.daily_success.successes_title')}
          cardLabel={(i) => String(i)}
          placeholder={(i) =>
            i === 0
              ? t('daily.success_modal.success_placeholder_1')
              : i === 1
                ? t('daily.success_modal.success_placeholder_2')
                : t('daily.success_modal.success_placeholder_3')
          }
          items={value.successes}
          onUpdate={(i, content) => {
            const next = [...value.successes];
            next[i] = { ...next[i], content };
            onChange({ ...value, successes: next });
          }}
          aiPrefill={aiPrefill?.successes}
          idPrefix="success"
          cardTestId="success-card"
        />

        <JournalCardGrid
          title={t('daily.success_modal.gratitude_title')}
          cardLabel={(i) => String(i)}
          placeholder={(i) =>
            i === 0
              ? t('daily.success_modal.gratitude_placeholder_1')
              : i === 1
                ? t('daily.success_modal.gratitude_placeholder_2')
                : t('daily.success_modal.gratitude_placeholder_3')
          }
          items={value.gratitudes}
          onUpdate={(i, content) => {
            const next = [...value.gratitudes];
            next[i] = { ...next[i], content };
            onChange({ ...value, gratitudes: next });
          }}
          idPrefix="gratitude"
          cardTestId="gratitude-card"
        />

        <JournalCardGrid
          title={t('daily.success_modal.adventures_title')}
          cardLabel={(i) => String(i)}
          placeholder={(i) =>
            i === 0
              ? t('daily.success_modal.adventure_placeholder_1')
              : i === 1
                ? t('daily.success_modal.adventure_placeholder_2')
                : t('daily.success_modal.adventure_placeholder_3')
          }
          items={value.adventures}
          onUpdate={(i, content) => {
            const next = [...value.adventures];
            next[i] = { ...next[i], content };
            onChange({ ...value, adventures: next });
          }}
          idPrefix="adventure"
          cardTestId="adventure-card"
        />

        <JournalCardGrid
          title={t('daily.success_modal.excitements_title')}
          cardLabel={(i) => String(i)}
          placeholder={(i) =>
            i === 0
              ? t('daily.success_modal.excitement_placeholder_1')
              : i === 1
                ? t('daily.success_modal.excitement_placeholder_2')
                : t('daily.success_modal.excitement_placeholder_3')
          }
          items={value.excitements}
          onUpdate={(i, content) => {
            const next = [...value.excitements];
            next[i] = { ...next[i], content };
            onChange({ ...value, excitements: next });
          }}
          idPrefix="excitement"
          cardTestId="excitement-card"
        />
      </ColumnsRow>

      <ExtrasRow>
        {/*
          Affirmation render priority:
          1. value.affirmation (journal store) — wins for today AND past day
          2. live fetch in flight (loading)
          3. live fetch result (bridge: cached → louisehay.com → random fallback)
          4. error states (404 not_captured → offline/lookup_failed → none)
        */}
        {value.affirmation ? (
          <AffirmationInline>
            ✨ "{value.affirmation}"
            <AffirmationMetaInline>
              {isToday
                ? (metaText ?? t('daily.success_modal.affirmation_meta_today'))
                : t('daily.success_modal.affirmation_meta_date', { date: formatShortDate(targetDate!, language) })}
            </AffirmationMetaInline>
          </AffirmationInline>
        ) : affirmation.loading ? (
          <AffirmationStatus>{t('daily.success_modal.affirmation_loading')}</AffirmationStatus>
        ) : affirmation.data ? (
          <AffirmationInline>
            ✨ "{affirmation.data.text}"
            {isToday
              ? metaText && <AffirmationMetaInline>{metaText}</AffirmationMetaInline>
              : (
                <AffirmationMetaInline>
                  {t('daily.success_modal.affirmation_meta_date', { date: formatShortDate(targetDate!, language) })}
                </AffirmationMetaInline>
              )}
          </AffirmationInline>
        ) : (affirmation.error as Error & { status?: number })?.status === 404 ? (
          <AffirmationStatus>{t('daily.success_modal.affirmation_not_captured')}</AffirmationStatus>
        ) : affirmation.error ? (
          <AffirmationStatus>
            {isToday
              ? t('daily.success_modal.affirmation_offline')
              : t('daily.success_modal.affirmation_lookup_failed')}
          </AffirmationStatus>
        ) : (
          <AffirmationStatus>{t('daily.success_modal.affirmation_none')}</AffirmationStatus>
        )}
        <MoodEmojiRow data-testid="mood-selector" role="group" aria-label={t('planner.daily_success.mood_title')}>
          {moods.map((m) => (
            <MoodEmojiButton
              key={m.value}
              $selected={value.mood === m.value}
              onClick={() => onChange({ ...value, mood: m.value })}
              type="button"
              title={m.label}
              aria-label={m.label}
              aria-pressed={value.mood === m.value}
            >
              {m.emoji}
            </MoodEmojiButton>
          ))}
        </MoodEmojiRow>
      </ExtrasRow>
    </>
  );
}
