/**
 * WeeklyReviewModal — surfaces an AI-generated weekly review draft so the user
 * can review/edit the four AI fields (challenges, nextWeekAdjustments, mood,
 * satisfaction) and resolve it. Draft-only: saving marks the draft resolved and
 * POSTs a verdict to the training corpus; it does not persist a WeeklyReview
 * journal entry. Mirrors DailySuccessModal's draft mode.
 */
import { useEffect, useState } from 'react';
import styled from 'styled-components';
import { Button, Modal } from '../../../components/ui';
import { useJournalStore } from '../../../stores/journal-store';
import { buildWeeklyReviewVerdict } from '../../../lib/review-verdict';
import type { WeeklyReviewOutput } from '../../../lib/ai/prompts/common';
import { MOOD_VALUES, type Mood } from '../../../types/mood';
import { useTranslation } from '../../../lib/i18n/useTranslation';
import { BRIDGE_URL, bridgeHeaders } from '../../../lib/bridge';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  draftId?: string;
}

const MOOD_EMOJI: Record<Mood, string> = { amazing: '🤩', cool: '😎', great: '😄', happy: '😁', pleased: '😊' };

const Field = styled.label`
  display: block;
  margin-bottom: 16px;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.secondary};
`;
const TextArea = styled.textarea`
  width: 100%;
  margin-top: 6px;
  min-height: 64px;
  padding: 8px;
  border: 1px solid ${({ theme }) => theme.colors.border.secondary};
  border-radius: 6px;
  font: inherit;
  resize: vertical;
`;
const Row = styled.div`
  display: flex;
  gap: 8px;
  margin-top: 6px;
  align-items: center;
`;
const EmojiBtn = styled.button<{ $selected: boolean }>`
  border: none;
  background: transparent;
  font-size: ${({ theme }) => theme.typography.sizes.lg};
  padding: 2px 4px;
  cursor: pointer;
  opacity: ${({ $selected }) => ($selected ? 1 : 0.45)};
  transform: ${({ $selected }) => ($selected ? 'scale(1.18)' : 'scale(1)')};
  &:hover { opacity: 1; }
`;
const SatBtn = styled.button<{ $selected: boolean }>`
  width: 32px; height: 32px; cursor: pointer;
  border-radius: 6px;
  border: 1px solid ${({ theme }) => theme.colors.border.secondary};
  background: ${({ $selected, theme }) => ($selected ? theme.colors.accent.primary : 'transparent')};
  color: ${({ $selected, theme }) => ($selected ? theme.colors.text.inverse : theme.colors.text.primary)};
`;
const Footer = styled.div`
  display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px;
`;

export function WeeklyReviewModal({ isOpen, onClose, draftId }: Props) {
  const { t } = useTranslation();
  const getReviewDrafts = useJournalStore((s) => s.getReviewDrafts);
  const saveDraftAsEntry = useJournalStore((s) => s.saveDraftAsEntry);
  const dismissDraft = useJournalStore((s) => s.dismissDraft);

  const [ai, setAi] = useState<WeeklyReviewOutput | null>(null);
  const [traceId, setTraceId] = useState<string | null>(null);
  const [resolvedId, setResolvedId] = useState<string | null>(null);
  const [challenges, setChallenges] = useState('');
  const [nextWeekAdjustments, setNextWeekAdjustments] = useState('');
  const [mood, setMood] = useState<Mood>('great');
  const [satisfaction, setSatisfaction] = useState<WeeklyReviewOutput['satisfaction']>(3);

  useEffect(() => {
    if (!isOpen || !draftId) { setAi(null); return; }
    const found = getReviewDrafts().find((d) => d.id === draftId && d.type === 'weekly');
    if (!found) { setAi(null); return; }
    const out = found.aiOutput as WeeklyReviewOutput;
    setAi(out);
    setTraceId(found.traceId ?? null);
    setResolvedId(found.id);
    setChallenges(out.challenges ?? '');
    setNextWeekAdjustments(out.nextWeekAdjustments ?? '');
    setMood(out.mood ?? 'great');
    setSatisfaction(out.satisfaction ?? 3);
  }, [isOpen, draftId, getReviewDrafts]);

  if (isOpen && draftId && !ai) {
    return (
      <Modal isOpen={isOpen} onClose={onClose} title={t('weekly.review_draft.title')} size="md">
        <div style={{ padding: '24px 0', textAlign: 'center', opacity: 0.6 }}>{t('weekly.review_draft.not_found')}</div>
      </Modal>
    );
  }

  const postVerdict = (body: unknown) =>
    fetch(`${BRIDGE_URL}/api/game/verdicts`, { method: 'POST', headers: bridgeHeaders(), body: JSON.stringify(body) })
      .catch(() => { /* best-effort: never block the user */ });

  const handleSave = async () => {
    if (!ai || !resolvedId) { onClose(); return; }
    const fieldsChanged: string[] = [];
    if (challenges !== ai.challenges) fieldsChanged.push('challenges');
    if (nextWeekAdjustments !== ai.nextWeekAdjustments) fieldsChanged.push('nextWeekAdjustments');
    if (mood !== ai.mood) fieldsChanged.push('mood');
    if (satisfaction !== ai.satisfaction) fieldsChanged.push('satisfaction');

    const userFinal = { challenges, nextWeekAdjustments, mood, satisfaction };
    saveDraftAsEntry(resolvedId, userFinal); // weekly: marks saved, persists no entry
    await postVerdict(buildWeeklyReviewVerdict({ traceId, aiOutput: ai, userFinal, fieldsChanged }));
    onClose();
  };

  const handleDismiss = () => {
    if (ai && resolvedId) {
      void postVerdict(buildWeeklyReviewVerdict({ traceId, aiOutput: ai, reject: true }));
      dismissDraft(resolvedId);
    }
    onClose();
  };

  // NOTE: the Modal close (X / backdrop) routes to plain `onClose` (snooze) —
  // only the explicit Dismiss button rejects the draft.
  return (
    <Modal isOpen={isOpen} onClose={onClose} title={t('weekly.review_draft.title')} size="md">
      <div style={{ marginBottom: 12, opacity: 0.8 }}>✨ {t('weekly.review_draft.banner')}</div>

      <Field>
        {t('weekly.review_draft.challenges')}
        <TextArea aria-label={t('weekly.review_draft.challenges')} value={challenges} onChange={(e) => setChallenges(e.target.value)} />
      </Field>
      <Field>
        {t('weekly.review_draft.next_week_adjustments')}
        <TextArea aria-label={t('weekly.review_draft.next_week_adjustments')} value={nextWeekAdjustments} onChange={(e) => setNextWeekAdjustments(e.target.value)} />
      </Field>

      <Field>
        {t('weekly.review_draft.mood')}
        <Row role="group" aria-label={t('weekly.review_draft.mood')}>
          {MOOD_VALUES.map((m) => (
            <EmojiBtn key={m} type="button" $selected={mood === m} aria-pressed={mood === m} aria-label={m} onClick={() => setMood(m)}>
              {MOOD_EMOJI[m]}
            </EmojiBtn>
          ))}
        </Row>
      </Field>

      <Field>
        {t('weekly.review_draft.satisfaction')}
        <Row role="group" aria-label={t('weekly.review_draft.satisfaction')}>
          {[1, 2, 3, 4, 5].map((n) => (
            <SatBtn key={n} type="button" $selected={satisfaction === n} aria-pressed={satisfaction === n}
              onClick={() => setSatisfaction(n as WeeklyReviewOutput['satisfaction'])}>{n}</SatBtn>
          ))}
        </Row>
      </Field>

      <Footer>
        <Button variant="ghost" onClick={handleDismiss}>{t('weekly.review_draft.dismiss')}</Button>
        <Button onClick={handleSave}>{t('weekly.review_draft.save')}</Button>
      </Footer>
    </Modal>
  );
}
