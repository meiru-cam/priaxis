/**
 * SeasonWizardModal Component
 * Single-page form for creating and editing seasons. Combines basic info,
 * SMART planning fields, value selection, and rewards into one screen.
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import { Modal } from '../../../components/ui';
import { FormButton as Button } from '../../../components/form';
import { useSaveShortcut } from '../../../hooks/useSaveShortcut';
import { useFormModalLifecycle } from '../../../hooks/useFormModalLifecycle';
import { useTranslation } from '../../../lib/i18n/useTranslation';
import { getLocalizedCategoryName } from '../../../lib/i18n/category-utils';
import type { Season, Category } from '../../../types/task';
import {
  ActionBar,
  ButtonRow,
  DangerButton,
  StepDescription,
  WizardContainer,
} from './SeasonWizardModal.styles';
import {
  buildSeasonPayload,
  canSubmit,
  draftFromSeason,
  emptyDraft,
  type SeasonWizardDraft,
} from './SeasonWizardModal.utils';
import { Step1BasicSmart } from './SeasonWizardSteps/Step1BasicSmart';

interface SeasonWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (seasonData: Partial<Season>) => void;
  season?: Season | null;
  categories: Category[];
}

export function SeasonWizardModal({
  isOpen,
  onClose,
  onSubmit,
  season,
  categories,
}: SeasonWizardModalProps) {
  const { t, language } = useTranslation();

  const localizedCategoryName = useCallback(
    (categoryId: string, fallbackName?: string) =>
      getLocalizedCategoryName(categoryId, language, categories, t, fallbackName),
    [t, language, categories],
  );

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('career');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [important, setImportant] = useState<boolean>(false);
  const [context, setContext] = useState('');
  const [attainable, setAttainable] = useState('');
  const [motivation, setMotivation] = useState('');
  const [reward, setReward] = useState('');
  const [rewardTitle, setRewardTitle] = useState('');

  const draftKey = `season-wizard-draft:${season?.id || 'new'}`;

  const serializeDraft = useCallback((payload: SeasonWizardDraft) => JSON.stringify(payload), []);

  const snapshot = useMemo(() => serializeDraft({
    name,
    description,
    category,
    startDate,
    endDate,
    important,
    context,
    attainable,
    motivation,
    reward,
    rewardTitle,
  }), [
    name,
    description,
    category,
    startDate,
    endDate,
    important,
    context,
    attainable,
    motivation,
    reward,
    rewardTitle,
    serializeDraft,
  ]);

  const lifecycle = useFormModalLifecycle<SeasonWizardDraft>({
    draftKey,
    isOpen,
    getValue: () => ({
      name,
      description,
      category,
      startDate,
      endDate,
      important,
      context,
      attainable,
      motivation,
      reward,
      rewardTitle,
    }),
    getSnapshot: () => snapshot,
    onClose,
  });
  const { loadDraft, saveDraft, clearDraft, captureBaseline } = lifecycle;

  const saveDraftToStorage = useCallback(() => {
    saveDraft();
    captureBaseline(snapshot);
  }, [saveDraft, captureBaseline, snapshot]);

  // Reset form when modal opens
  useEffect(() => {
    if (!isOpen) return;

    const base: SeasonWizardDraft = season ? draftFromSeason(season) : emptyDraft();

    // Match QuestFormModal: when editing an existing season, ignore stale
    // localStorage drafts so the form always opens with the live season data.
    const draft = season ? null : loadDraft();
    const finalDraft: SeasonWizardDraft = draft ? { ...base, ...draft } : base;

    setName(finalDraft.name);
    setDescription(finalDraft.description);
    setCategory(finalDraft.category);
    setStartDate(finalDraft.startDate);
    setEndDate(finalDraft.endDate);
    setImportant(finalDraft.important ?? false);
    setContext(finalDraft.context);
    setAttainable(finalDraft.attainable);
    setMotivation(finalDraft.motivation);
    setReward(finalDraft.reward || '');
    setRewardTitle(finalDraft.rewardTitle);
    captureBaseline(serializeDraft(finalDraft));
  }, [isOpen, season?.id, serializeDraft, captureBaseline, loadDraft]);

  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        saveDraftToStorage();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, saveDraftToStorage]);

  const handleSubmit = useCallback(() => {
    if (!canSubmit({ name, category, startDate })) return;

    const seasonData = buildSeasonPayload(
      {
        name,
        description,
        category,
        startDate,
        endDate,
        important,
        context,
        attainable,
        motivation,
        reward,
        rewardTitle,
      },
      season ?? null,
    );

    onSubmit(seasonData);
    clearDraft();
    onClose();
  }, [
    name,
    category,
    startDate,
    season,
    description,
    endDate,
    rewardTitle,
    important,
    context,
    attainable,
    motivation,
    reward,
    onSubmit,
    onClose,
    clearDraft,
  ]);

  useSaveShortcut(handleSubmit, isOpen);

  const handleSaveDraftAndClose = () => {
    saveDraftToStorage();
    lifecycle.cancelConfirm();
    onClose();
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={lifecycle.requestClose}
        title={season ? t('season.modal_edit_title') : t('season.modal_create_title')}
        size="md"
      >
        <WizardContainer>
          <Step1BasicSmart
            name={name}
            setName={setName}
            description={description}
            setDescription={setDescription}
            category={category}
            setCategory={setCategory}
            startDate={startDate}
            setStartDate={setStartDate}
            endDate={endDate}
            setEndDate={setEndDate}
            important={important}
            setImportant={setImportant}
            context={context}
            setContext={setContext}
            attainable={attainable}
            setAttainable={setAttainable}
            motivation={motivation}
            setMotivation={setMotivation}
            reward={reward}
            setReward={setReward}
            rewardTitle={rewardTitle}
            setRewardTitle={setRewardTitle}
            categories={categories}
            localizedCategoryName={localizedCategoryName}
          />

          <ButtonRow>
            <ActionBar />
            <ActionBar>
              <Button type="button" onClick={saveDraftToStorage}>
                {t('common.save')}
              </Button>
              <Button type="button" onClick={lifecycle.requestClose}>
                {t('common.cancel')}
              </Button>
              <Button type="button" $variant="primary" onClick={handleSubmit} disabled={!canSubmit({ name, category, startDate })}>
                {season ? t('season.btn_save') : t('season.btn_create')}
              </Button>
            </ActionBar>
          </ButtonRow>
        </WizardContainer>
      </Modal>

      <Modal
        isOpen={lifecycle.showConfirm}
        onClose={lifecycle.cancelConfirm}
        title={t('season.modal_unsaved_title')}
        size="sm"
        footer={(
          <>
            <Button type="button" onClick={lifecycle.cancelConfirm}>{t('season.btn_continue_edit')}</Button>
            <DangerButton type="button" onClick={lifecycle.forceClose}>{t('season.btn_discard_close')}</DangerButton>
            <Button type="button" $variant="primary" onClick={handleSaveDraftAndClose}>{t('season.btn_save_close')}</Button>
          </>
        )}
      >
        <StepDescription style={{ marginBottom: 0 }}>{t('season.modal_unsaved_message')}</StepDescription>
      </Modal>
    </>
  );
}

export default SeasonWizardModal;
