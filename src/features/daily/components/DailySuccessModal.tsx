/**
 * DailySuccessModal — Daily journal entry modal.
 *
 * Two modes share the same shell:
 *   1. Manual mode (default): user clicked the journal card. Loads an existing
 *      entry if present, lets the user edit/save in place. Stays open with a
 *      "Saved" indicator after save.
 *   2. AI-draft mode (when `draftId` is provided): an AI agent generated a
 *      proposed entry. Loads the draft from the journal store, shows an "AI
 *      generated this draft" banner + 1–5 star rating row, lets the user edit
 *      the prefill, and on save/dismiss POSTs a verdict (`/api/game/verdicts`)
 *      to the bridge for the training corpus. Closes after save/dismiss.
 *      Replaces the previous separate DailyReviewDraftModal.
 *
 * Both modes render the shared DailyJournalFormFields so the field layout
 * stays identical across surfaces.
 */

import { useState, useEffect } from 'react';
import styled from 'styled-components';
import { Button, Modal } from '../../../components/ui';
import { useJournalStore } from '../../../stores/journal-store';
import type { DailySuccessEntry } from '../../../types/journal';
import type { DailyReviewDraft } from '../../../types/review-draft';
import { buildReviewVerdict } from '../../../lib/review-verdict';
import { normalizeGratitude } from '../../../types/journal';
import { DEFAULT_MOOD, isMood } from '../../../types/mood';
import { useTranslation } from '../../../lib/i18n/useTranslation';
import { BRIDGE_URL, bridgeHeaders } from '../../../lib/bridge';
import {
  DailyJournalFormFields,
  emptyDailyJournalState,
  type DailyJournalFormState,
  type SuccessItem,
} from './DailyJournalFormFields';

const Footer = styled.div`
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
  padding-top: 8px;
  margin-bottom: -8px;
  border-top: 1px solid ${({ theme }) => theme.colors.border.primary};
`;

const SavedIndicator = styled.span`
  color: ${({ theme }) => theme.colors.status.success.text};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  display: flex;
  align-items: center;
  gap: 4px;
`;

const Banner = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  margin: 0 0 16px 0;
  background: ${({ theme }) => theme.colors.accent.primary}14;
  border: 1px solid ${({ theme }) => theme.colors.accent.primary}55;
  border-radius: 10px;
  color: ${({ theme }) => theme.colors.text.primary};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  line-height: 1.4;
`;

const BannerEmoji = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.lg};
`;

const Divider = styled.hr`
  border: none;
  border-top: 1px solid ${({ theme }) => theme.colors.border.primary};
  margin: 18px 0;
`;

const FieldLabel = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: 600;
  color: ${({ theme }) => theme.colors.text.secondary};
  margin-bottom: 5px;
`;

const StarRow = styled.div`
  display: flex;
  gap: 6px;
  align-items: center;
`;

const StarButton = styled.button<{ $active: boolean }>`
  background: none;
  border: none;
  cursor: pointer;
  font-size: ${({ theme }) => theme.typography.sizes.xl};
  line-height: 1;
  color: ${({ $active, theme }) => $active ? '#f59e0b' : theme.colors.border.primary};
  transition: color 0.15s, transform 0.15s;
  padding: 2px;

  &:hover { transform: scale(1.2); color: #f59e0b; }
`;

const RatingLabel = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.secondary};
  margin-left: 6px;
`;

interface DailySuccessModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Manual-entry mode: target date (defaults to today). */
  date?: Date;
  /** AI-draft mode: pending draft id. When set, overrides `date` and loads the draft. */
  draftId?: string;
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function padTo3<T extends { content: string }>(items: T[], empty: T): T[] {
  if (items.length >= 3) return items.slice(0, 3);
  return [...items, ...Array(3 - items.length).fill(empty)];
}

function entryToFormState(entry: DailySuccessEntry | undefined): DailyJournalFormState {
  if (!entry) return emptyDailyJournalState();
  return {
    successes: padTo3(entry.successes ?? [], { content: '' }),
    gratitudes: padTo3(normalizeGratitude(entry.gratitude), { content: '' }),
    adventures: padTo3(entry.adventures ?? [], { content: '' }),
    excitements: padTo3(entry.excitements ?? [], { content: '' }),
    affirmation: entry.affirmation || '',
    mood: entry.mood || DEFAULT_MOOD,
    moodNote: entry.moodNote || '',
  };
}

function draftToFormState(draft: DailyReviewDraft): DailyJournalFormState {
  const aiOut = draft.aiOutput;
  // `aiOutput` is typed as `DailyReviewOutput | WeeklyReviewOutput` on the
  // shared draft, but a `DailyReviewDraft` always carries a daily output.
  // Narrow via property check rather than casting.
  const aiSuccessesRaw = 'successes' in aiOut ? aiOut.successes : [];

  const coerce = (s: { content: string; category?: string } | undefined): SuccessItem => ({
    content: s?.content ?? '',
    category: s?.category as SuccessItem['category'],
  });
  const successes: SuccessItem[] = [
    coerce(aiSuccessesRaw[0]),
    coerce(aiSuccessesRaw[1]),
    coerce(aiSuccessesRaw[2]),
  ];

  // AI output is prompted to emit the current mood vocab, but coerce
  // defensively in case the model drifts or an older draft is loaded.
  const mood: DailySuccessEntry['mood'] = isMood(aiOut.mood) ? aiOut.mood : DEFAULT_MOOD;

  return {
    successes,
    gratitudes: [{ content: '' }, { content: '' }, { content: '' }],
    adventures: [{ content: '' }, { content: '' }, { content: '' }],
    excitements: [{ content: '' }, { content: '' }, { content: '' }],
    affirmation: '',
    mood,
    moodNote: '',
  };
}

export function DailySuccessModal({ isOpen, onClose, date, draftId }: DailySuccessModalProps) {
  const { t } = useTranslation();
  const addDailyEntry = useJournalStore((s) => s.addDailyEntry);
  const updateDailyEntry = useJournalStore((s) => s.updateDailyEntry);
  const getDailyEntryByDate = useJournalStore((s) => s.getDailyEntryByDate);
  const getReviewDrafts = useJournalStore((s) => s.getReviewDrafts);
  const saveDraftAsEntry = useJournalStore((s) => s.saveDraftAsEntry);
  const dismissDraft = useJournalStore((s) => s.dismissDraft);

  const [draft, setDraft] = useState<DailyReviewDraft | null>(null);
  const [form, setForm] = useState<DailyJournalFormState>(emptyDailyJournalState());
  const [saved, setSaved] = useState(false);
  const [draftRating, setDraftRating] = useState(0);

  // Resolve draft when in draft mode
  useEffect(() => {
    if (!isOpen || !draftId) {
      setDraft(null);
      return;
    }
    const drafts = getReviewDrafts();
    const found = drafts.find((d) => d.id === draftId && !('weekStartDate' in d)) as DailyReviewDraft | undefined;
    setDraft(found ?? null);
    if (found) {
      setForm(draftToFormState(found));
      setDraftRating(0);
    }
  }, [isOpen, draftId, getReviewDrafts]);

  // Resolve target date from draft or prop
  const targetDate = draft?.date ? new Date(draft.date + 'T00:00:00') : (date || new Date());
  const targetDateStr = draft?.date ?? toLocalDateKey(targetDate);
  const isToday = targetDateStr === toLocalDateKey(new Date());

  const entry = getDailyEntryByDate(targetDateStr);
  // `getDailyEntryByDate` reconstructs a fresh DailySuccessEntry object on every
  // call (see `reviewToDailyEntry` in journal-store), so using `entry` directly
  // as a useEffect dep would loop. Key on its stable identity instead.
  const entryId = entry?.id;
  const entryUpdatedAt = entry?.updatedAt;

  // Load existing entry in manual mode
  useEffect(() => {
    if (!isOpen || draftId) return;
    setForm(entryToFormState(entry));
    setSaved(!!entry);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, draftId, entryId, entryUpdatedAt]);

  const handleChange = (next: DailyJournalFormState) => {
    setForm(next);
    setSaved(false);
  };

  const handleSaveManual = () => {
    const newEntry: DailySuccessEntry = {
      id: entry?.id || `ds_${targetDateStr}`,
      date: targetDateStr,
      createdAt: entry?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      successes: form.successes.filter((s) => s.content.trim()),
      gratitude: form.gratitudes.filter((g) => g.content.trim()),
      adventures: form.adventures.filter((a) => a.content.trim()),
      excitements: form.excitements.filter((e) => e.content.trim()),
      affirmation: form.affirmation.trim(),
      mood: form.mood,
      moodNote: form.moodNote.trim() || undefined,
      energyLevel: entry?.energyLevel ?? 'medium',
    };

    if (entry) updateDailyEntry(entry.id, newEntry);
    else addDailyEntry(newEntry);

    setSaved(true);
  };

  const handleSaveDraft = async () => {
    if (!draft) {
      onClose();
      return;
    }

    const userEdits: Record<string, unknown> = {
      successes: form.successes.filter((s) => s.content.trim()),
      gratitude: form.gratitudes.filter((g) => g.content.trim()),
      adventures: form.adventures.filter((a) => a.content.trim()),
      excitements: form.excitements.filter((e) => e.content.trim()),
      affirmation: form.affirmation.trim(),
      mood: form.mood,
      moodNote: form.moodNote.trim() || undefined,
      energyLevel: 'medium',
      updatedAt: new Date().toISOString(),
    };

    // Compute fields the user changed vs the AI suggestion (used as a training signal)
    const aiOut = draft.aiOutput;
    const fieldsChanged: string[] = [];

    const aiSuccessesRaw = 'successes' in aiOut ? aiOut.successes : [];
    const aiSuccessTexts = aiSuccessesRaw.map((s) => s.content);
    const userSuccessTexts = form.successes.map((s) => s.content);
    if (JSON.stringify(aiSuccessTexts) !== JSON.stringify(userSuccessTexts)) {
      fieldsChanged.push('successes');
    }

    if (aiOut.mood !== form.mood) fieldsChanged.push('mood');
    if (form.gratitudes.some((g) => g.content.trim())) fieldsChanged.push('gratitude');
    if (form.adventures.some((a) => a.content.trim())) fieldsChanged.push('adventures');
    if (form.excitements.some((e) => e.content.trim())) fieldsChanged.push('excitements');
    if (form.affirmation.trim()) fieldsChanged.push('affirmation');
    if (form.moodNote.trim()) fieldsChanged.push('moodNote');

    saveDraftAsEntry(draft.id, userEdits);

    const verdict = buildReviewVerdict({
      traceId: draft.traceId,
      aiOutput: draft.aiOutput as import('../../../lib/ai/prompts/common').DailyReviewOutput,
      userSuccesses: form.successes.filter((s) => s.content.trim()),
      userMood: form.mood,
      fieldsChanged,
      rating: draftRating > 0 ? draftRating : null,
    });

    try {
      await fetch(`${BRIDGE_URL}/api/game/verdicts`, {
        method: 'POST',
        headers: bridgeHeaders(),
        body: JSON.stringify(verdict),
      });
    } catch {
      // Best-effort: verdict POST failure must not block the user.
    }

    onClose();
  };

  const handleDismissDraft = () => {
    if (draft) {
      const verdict = buildReviewVerdict({
        traceId: draft.traceId,
        aiOutput: draft.aiOutput as import('../../../lib/ai/prompts/common').DailyReviewOutput,
        reject: true,
      });
      void fetch(`${BRIDGE_URL}/api/game/verdicts`, {
        method: 'POST',
        headers: bridgeHeaders(),
        body: JSON.stringify(verdict),
      }).catch(() => { /* best-effort */ });
      dismissDraft(draft.id);
    }
    onClose();
  };

  const isDraftMode = !!draftId;

  // In draft mode but the draft wasn't found (e.g., already saved/dismissed elsewhere)
  if (isDraftMode && !draft) {
    return (
      <Modal isOpen={isOpen} onClose={onClose} title={t('daily.review_draft.title')} size="md">
        <div style={{ padding: '24px 0', textAlign: 'center', opacity: 0.6 }}>
          {t('daily.review_draft.not_found')}
        </div>
      </Modal>
    );
  }

  const dateLabel = draft?.date
    ? new Date(draft.date + 'T00:00:00').toLocaleDateString(undefined, {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
      })
    : '';

  const title = isDraftMode
    ? `${t('daily.review_draft.title')} — ${dateLabel}`
    : (isToday
        ? t('daily.success_modal.today_title')
        : t('daily.success_modal.date_title', { date: targetDateStr }));

  const hasContent =
    form.successes.some((s) => s.content.trim()) ||
    form.gratitudes.some((g) => g.content.trim()) ||
    form.adventures.some((a) => a.content.trim()) ||
    form.excitements.some((e) => e.content.trim());

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      size="md"
    >
      {/*
        Draft mode: the modal's X (and backdrop click) routes to plain
        `onClose`, NOT to `handleDismissDraft`. This is a deliberate "snooze"
        affordance — closing the modal leaves the draft in `pending` so the
        useReviewDraftListener mount-poll surfaces it again on the next page
        load. Saving consumes the draft; the explicit "Dismiss" button in
        the footer permanently throws it away.
      */}
      {isDraftMode && (
        <Banner>
          <BannerEmoji>✨</BannerEmoji>
          <span>{t('daily.review_draft.banner')}</span>
        </Banner>
      )}

      <DailyJournalFormFields
        value={form}
        onChange={handleChange}
        aiPrefill={isDraftMode ? { successes: true, mood: true } : undefined}
        targetDate={targetDateStr}
      />

      {isDraftMode && (
        <>
          <Divider />
          <FieldLabel>{t('daily.review_draft.rating_prompt')}</FieldLabel>
          <StarRow>
            {[1, 2, 3, 4, 5].map((star) => (
              <StarButton
                key={star}
                $active={draftRating >= star}
                onClick={() => setDraftRating(star === draftRating ? 0 : star)}
                aria-label={`Rate ${star} star${star > 1 ? 's' : ''}`}
                type="button"
              >
                ★
              </StarButton>
            ))}
            {draftRating > 0 && <RatingLabel>{draftRating} / 5</RatingLabel>}
          </StarRow>
        </>
      )}

      <Footer>
        {!isDraftMode && saved && <SavedIndicator>{t('daily.success_modal.saved')}</SavedIndicator>}
        <Button
          variant="ghost"
          size="sm"
          onClick={isDraftMode ? handleDismissDraft : onClose}
        >
          {isDraftMode ? t('daily.review_draft.dismiss') : t('daily.success_modal.close')}
        </Button>
        <Button
          size="sm"
          onClick={isDraftMode ? handleSaveDraft : handleSaveManual}
          disabled={!isDraftMode && !hasContent}
        >
          {isDraftMode
            ? t('daily.review_draft.save')
            : (entry ? t('planner.daily_success.update') : t('planner.daily_success.save'))}
        </Button>
      </Footer>
    </Modal>
  );
}

export default DailySuccessModal;
