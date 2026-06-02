/**
 * QuestFormModal Component
 * Modal for creating and editing quests
 */

import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import styled from 'styled-components';
import { useForm, useWatch, useFieldArray } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Modal, ConfirmModal } from '../../../components/ui';
import { DatePicker } from '../../../components/ui/DatePicker';
import {
  Form,
  FormGroup,
  ButtonRow,
  ValidationErrorText,
  FormInput as Input,
  FormSelect as Select,
  FormButton as Button,
  QuickDateButton,
} from '../../../components/form';
import { useSaveShortcut } from '../../../hooks/useSaveShortcut';
import { useFormModalLifecycle } from '../../../hooks/useFormModalLifecycle';
import { useTranslation } from '../../../lib/i18n/useTranslation';
import type { MainQuest, Season, CustomTask } from '../../../types/task';
import { getEffectiveSeasonStatus, isDateInFuture } from '../../../lib/hierarchy-status';
import { parseDefinitionOfDone } from '../../../stores/helpers/season-utils';
import { toDateKey } from '../../../stores/helpers/date-utils';
import { useGameStore } from '../../../stores';

interface QuestFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (questData: Partial<MainQuest>) => void;
  quest?: MainQuest | null;
  seasons?: Season[];
  initialSeasonId?: string;
  /** Tasks linked to this quest, used to mark completed Definition-of-Done items. */
  linkedTasks?: CustomTask[];
}

const questFormSchema = z.object({
  title: z.string().trim().min(1),
  dodItems: z.array(z.object({ text: z.string() })),
  important: z.boolean(),
  linkedSeasonId: z.string(),
  unlockTime: z.string(),
  deadline: z.string(),
  reward: z.string(),
});

type QuestFormValues = z.infer<typeof questFormSchema>;

// ==================== Compact styles (matches TaskFormModal) ====================

const FormBody = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const FormGrid = styled.div`
  display: grid;
  gap: 10px;
  grid-template-columns: 1fr;

  @media (min-width: 600px) {
    grid-template-columns: 1fr 1.2fr;
    column-gap: 16px;
  }
`;

const FormCol = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
`;

const FormFooter = styled.div`
  margin-top: 2px;
  @media (min-width: 600px) {
    grid-column: 1 / -1;
  }
`;

const SelectorGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

/** Inline pair of two SelectorGroups on the same row (e.g. importance + season). */
const SelectorRow = styled.div`
  display: flex;
  gap: 12px;
  align-items: flex-end;
  flex-wrap: wrap;
  > * { flex: 1; min-width: 120px; }
`;

const SelectorLabel = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
  font-weight: 500;
`;

const Pill = styled.button<{ $active: boolean; $variant?: 'default' | 'danger' }>`
  border: 1px solid ${({ $active, $variant, theme }) => {
    if ($active && $variant === 'danger') return theme.colors.status.danger.text;
    if ($active) return theme.colors.accent.purple;
    return theme.colors.border.secondary;
  }};
  background: ${({ $active, $variant, theme }) => {
    if ($active && $variant === 'danger') return theme.colors.status.danger.text + '18';
    if ($active) return theme.colors.card.purple.bg;
    return 'transparent';
  }};
  color: ${({ $active, $variant, theme }) => {
    if ($active && $variant === 'danger') return theme.colors.status.danger.text;
    if ($active) return theme.colors.text.primary;
    return theme.colors.text.tertiary;
  }};
  border-radius: 12px;
  padding: 3px 9px;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  cursor: pointer;
  transition: all 0.15s ease;
  white-space: nowrap;
`;

const CompactInput = styled(Input)`
  box-sizing: border-box;
  min-height: 28px;
  height: 28px;
  padding: 2px 10px;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
`;

const DodList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 200px;
  overflow-y: auto;
  padding-right: 4px;
  &::-webkit-scrollbar { width: 4px; }
  &::-webkit-scrollbar-track { background: transparent; }
  &::-webkit-scrollbar-thumb { background: ${({ theme }) => theme.colors.border.secondary}; border-radius: 4px; }
`;

const DodRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const DodCheckbox = styled.span<{ $checked: boolean; $clickable?: boolean }>`
  flex-shrink: 0;
  width: 14px;
  height: 14px;
  border-radius: 3px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 700;
  line-height: 1;
  border: 1.5px solid ${({ theme, $checked }) => ($checked ? theme.colors.semantic.success : theme.colors.text.tertiary)};
  background: ${({ theme, $checked }) => ($checked ? theme.colors.semantic.success : 'transparent')};
  color: ${({ theme, $checked }) => ($checked ? theme.colors.text.inverse : 'transparent')};
  ${({ $clickable, theme }) => $clickable && `
    cursor: pointer;
    &:hover {
      border-color: ${theme.colors.semantic.success};
      background: ${theme.colors.semantic.success}33;
    }
  `}
`;

const DodItemInput = styled(Input)`
  flex: 1;
  box-sizing: border-box;
  min-height: 26px;
  height: 26px;
  padding: 2px 10px;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
`;

const DodRemoveButton = styled.button`
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  border: none;
  background: transparent;
  color: ${({ theme }) => theme.colors.text.tertiary};
  border-radius: 4px;
  cursor: pointer;
  font-size: ${({ theme }) => theme.typography.sizes.base};
  line-height: 1;
  &:hover { color: ${({ theme }) => theme.colors.status.danger.text}; background: ${({ theme }) => theme.colors.status.danger.text + '18'}; }
`;

const DodAddButton = styled.button`
  align-self: flex-start;
  border: 1px dashed ${({ theme }) => theme.colors.border.secondary};
  background: transparent;
  color: ${({ theme }) => theme.colors.text.tertiary};
  border-radius: 6px;
  padding: 4px 10px;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  cursor: pointer;
  transition: all 0.15s ease;
  &:hover { border-color: ${({ theme }) => theme.colors.accent.purple}; color: ${({ theme }) => theme.colors.accent.purple}; }
`;

const DateRow = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
`;

const DoneSection = styled.div`
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px solid ${({ theme }) => theme.colors.border.secondary};
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 120px;
  overflow-y: auto;
  padding-right: 4px;
  &::-webkit-scrollbar { width: 4px; }
  &::-webkit-scrollbar-track { background: transparent; }
  &::-webkit-scrollbar-thumb { background: ${({ theme }) => theme.colors.border.secondary}; border-radius: 4px; }
`;

const DoneHeader = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
  font-weight: 600;
`;

const DoneRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.tertiary};
  text-decoration: line-through;
`;

function buildDefaultValues(params: {
  quest?: MainQuest | null;
  initialSeasonId?: string;
}): QuestFormValues {
  const { quest, initialSeasonId } = params;

  if (quest) {
    const parsed = parseDefinitionOfDone(quest.definitionOfDone || '');
    return {
      title: quest.title,
      dodItems: parsed.length > 0 ? parsed.map((text) => ({ text })) : [{ text: '' }],
      important: quest.important ?? false,
      linkedSeasonId: quest.seasonId || '',
      unlockTime: quest.unlockTime || '',
      deadline: quest.deadline || '',
      reward: quest.reward || '',
    };
  }

  return {
    title: '',
    dodItems: [{ text: '' }],
    important: false,
    linkedSeasonId: initialSeasonId || '',
    unlockTime: '',
    deadline: '',
    reward: '',
  };
}

function shiftDateByDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return toDateKey(d);
}

export function QuestFormModal({
  isOpen,
  onClose,
  onSubmit,
  quest,
  seasons = [],
  initialSeasonId,
  linkedTasks = [],
}: QuestFormModalProps) {
  const { t } = useTranslation();
  const completeTask = useGameStore((s) => s.completeTask);
  const archiveTask = useGameStore((s) => s.archiveTask);
  const [durationError, setDurationError] = useState('');
  const initializedFormKeyRef = useRef<string | null>(null);

  const linkableSeasons = useMemo(
    () => seasons.filter((season) => getEffectiveSeasonStatus(season) !== 'archived'),
    [seasons]
  );

  const formTargetKey = `${quest?.id || 'new'}:${initialSeasonId || ''}`;
  const draftKey = `quest-form-draft:${formTargetKey}`;

  const {
    register,
    handleSubmit,
    reset,
    getValues,
    setValue,
    setFocus,
    control,
  } = useForm<QuestFormValues>({
    resolver: zodResolver(questFormSchema),
    defaultValues: buildDefaultValues({ quest, initialSeasonId }),
  });

  const { fields: dodFields, append: appendDod, remove: removeDod } = useFieldArray({
    control,
    name: 'dodItems',
  });

  const formValues = useWatch({ control });
  const watchedDod = useWatch({ control, name: 'dodItems' });
  const watchedImportant = useWatch({ control, name: 'important' });
  const watchedTitle = useWatch({ control, name: 'title' });
  const watchedUnlockTime = useWatch({ control, name: 'unlockTime' });
  const watchedDeadline = useWatch({ control, name: 'deadline' });

  // Map of active (uncompleted) task name → task, for DoD checkbox clicks.
  const activeTaskByName = useMemo(() => {
    const map = new Map<string, CustomTask>();
    for (const task of linkedTasks) {
      if (task.status !== 'completed' && task.name.trim()) {
        map.set(task.name.trim(), task);
      }
    }
    return map;
  }, [linkedTasks]);

  const handleDodCheck = useCallback((dodText: string, index: number) => {
    const task = activeTaskByName.get(dodText.trim());
    if (!task) return;
    completeTask(task.id);
    archiveTask(task.id);
    removeDod(index);
  }, [activeTaskByName, completeTask, archiveTask, removeDod]);

  // Completed linked tasks are archived out of the DoD (which mirrors only
  // active tasks), so surface them in a read-only "Done" group. Exclude any
  // whose name still appears as an active DoD row to avoid showing twice, and
  // dedupe by trimmed name.
  const activeDodNames = new Set(
    (watchedDod ?? []).map((d) => (d?.text ?? '').trim()).filter(Boolean)
  );
  const doneTasks = (() => {
    const seen = new Set<string>();
    return linkedTasks.filter((task) => {
      if (task.status !== 'completed') return false;
      const name = task.name.trim();
      if (!name || activeDodNames.has(name) || seen.has(name)) return false;
      seen.add(name);
      return true;
    });
  })();

  const lifecycle = useFormModalLifecycle<QuestFormValues>({
    draftKey,
    isOpen,
    getValue: () => getValues(),
    watchedValue: formValues,
    validate: (raw) => {
      const base = buildDefaultValues({ quest, initialSeasonId });
      const merged = { ...base, ...(raw as Partial<QuestFormValues>) };
      const validated = questFormSchema.safeParse(merged);
      return validated.success ? validated.data : null;
    },
    getSnapshot: () => JSON.stringify(getValues()),
    onClose,
  });
  const { loadDraft, clearDraft, captureBaseline } = lifecycle;

  // Reset only when the modal opens for a new target quest/context.
  useEffect(() => {
    if (!isOpen) {
      initializedFormKeyRef.current = null;
      return;
    }
    if (initializedFormKeyRef.current === formTargetKey) return;
    initializedFormKeyRef.current = formTargetKey;

    const base = buildDefaultValues({ quest, initialSeasonId });
    // For existing quests we always show the live data and ignore any stale
    // draft in localStorage — drafts there have caused edits to open with the
    // wrong quest's content. Drafts are still useful for new-quest flows so we
    // keep loading them when `quest` is null.
    const draft = quest ? null : loadDraft();
    const finalDraft = draft ?? base;

    reset(finalDraft);
    captureBaseline(JSON.stringify(finalDraft));
    setTimeout(() => setFocus('title'), 0);
  }, [isOpen, formTargetKey, draftKey, quest, initialSeasonId, reset, setFocus, captureBaseline, loadDraft]);

  const submitForm = (values: QuestFormValues) => {
    const parseDateInput = (v: string): Date | null => {
      if (!v) return null;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
      const [y, m, d] = v.split('-').map(Number);
      const parsed = new Date(y, m - 1, d);
      parsed.setHours(0, 0, 0, 0);
      return Number.isNaN(parsed.getTime()) ? null : parsed;
    };

    const unlockDate = parseDateInput(values.unlockTime);
    const deadlineDate = parseDateInput(values.deadline);
    if (unlockDate && deadlineDate) {
      const dayDiff = Math.floor((deadlineDate.getTime() - unlockDate.getTime()) / (24 * 60 * 60 * 1000));
      if (dayDiff < 0 || dayDiff > 14) {
        setDurationError(t('quest.validation_sprint_max_14_days'));
      } else {
        setDurationError('');
      }
    } else {
      setDurationError('');
    }

    const serializedDoD = values.dodItems
      .map((item) => item.text.trim())
      .filter((text) => text.length > 0)
      .map((text) => `- ${text}`)
      .join('\n');

    const questData: Partial<MainQuest> = {
      title: values.title.trim(),
      definitionOfDone: serializedDoD,
      progressType: 'percentage',
      progress: quest?.progress ?? 0,
      important: values.important,
      seasonId: values.linkedSeasonId || undefined,
      deadline: values.deadline || undefined,
      unlockTime: values.unlockTime || undefined,
      reward: values.reward.trim() || undefined,
      status: (() => {
        if (quest?.status === 'completed' || quest?.status === 'archived') return quest.status;
        const linkedSeason = values.linkedSeasonId
          ? linkableSeasons.find((s) => s.id === values.linkedSeasonId)
          : undefined;
        if (linkedSeason && getEffectiveSeasonStatus(linkedSeason) === 'locked') return 'locked';
        if (isDateInFuture(values.unlockTime || undefined)) return 'locked';
        if (quest?.status === 'paused') return 'paused';
        return 'active';
      })(),
    };

    onSubmit(questData);
    clearDraft();
    onClose();
  };

  const submitWithValidation = () => {
    void handleSubmit(submitForm)();
  };

  useSaveShortcut(submitWithValidation, isOpen);

  return (
    <Modal
      isOpen={isOpen}
      onClose={lifecycle.requestClose}
      title={quest ? t('quest.modal_edit_title') : t('quest.modal_create_title')}
      size="md"
      closeOnOverlayClick={false}
    >
      <Form
        onSubmit={handleSubmit(submitForm)}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
            e.preventDefault();
            submitWithValidation();
          }
        }}
      >
        <FormBody>
          <FormGrid>
            {/* LEFT: title + DoD */}
            <FormCol>
              <FormGroup>
                <CompactInput
                  id="quest-title"
                  placeholder={t('quest.placeholder_title')}
                  autoFocus
                  required
                  {...register('title')}
                />
              </FormGroup>

              <FormGroup>
                <SelectorLabel>{t('quest.label_dod')}</SelectorLabel>
                <DodList>
                  {dodFields.map((field, index) => {
                    const dodText = (watchedDod?.[index]?.text ?? '').trim();
                    const hasMatchingTask = activeTaskByName.has(dodText);
                    return (
                    <DodRow key={field.id}>
                      <DodCheckbox
                        $checked={false}
                        $clickable={hasMatchingTask}
                        onClick={hasMatchingTask ? () => handleDodCheck(dodText, index) : undefined}
                        title={hasMatchingTask ? t('quest.action.complete') : undefined}
                        {...(hasMatchingTask && {
                          role: 'checkbox' as const,
                          'aria-checked': false as const,
                          'aria-label': dodText,
                        })}
                      />
                      <DodItemInput
                        id={`quest-dod-${index}`}
                        placeholder={index === 0 ? t('quest.placeholder_dod_item') : ''}
                        {...register(`dodItems.${index}.text` as const)}
                        onKeyDown={(e) => {
                          if (e.key !== 'Enter') return;
                          e.preventDefault();
                          if (index === dodFields.length - 1) {
                            appendDod({ text: '' });
                          }
                          requestAnimationFrame(() => {
                            document.getElementById(`quest-dod-${index + 1}`)?.focus();
                          });
                        }}
                      />
                      {dodFields.length > 1 && (
                        <DodRemoveButton type="button" aria-label="remove" onClick={() => removeDod(index)}>
                          ×
                        </DodRemoveButton>
                      )}
                    </DodRow>
                  );})}
                  <DodAddButton type="button" onClick={() => appendDod({ text: '' })}>
                    + {t('quest.dod_add_item')}
                  </DodAddButton>
                </DodList>
                {doneTasks.length > 0 && (
                  <DoneSection aria-label={t('quest.label_dod_done', { n: doneTasks.length })}>
                    <DoneHeader>{t('quest.label_dod_done', { n: doneTasks.length })}</DoneHeader>
                    {doneTasks.map((task) => (
                      <DoneRow key={task.id} data-done-task="true">
                        <DodCheckbox $checked aria-hidden="true">✓</DodCheckbox>
                        <span>{task.name}</span>
                      </DoneRow>
                    ))}
                  </DoneSection>
                )}
              </FormGroup>
            </FormCol>

            {/* RIGHT: importance + season + dates + reward */}
            <FormCol>
              <SelectorRow>
                <SelectorGroup>
                  <SelectorLabel>{t('quest.label_importance')}</SelectorLabel>
                  <Pill
                    type="button"
                    $active={watchedImportant}
                    $variant="danger"
                    onClick={() => setValue('important', !watchedImportant, { shouldDirty: true })}
                  >
                    {watchedImportant ? '★ ' + t('task.important_yes') : '☆ ' + t('task.important_no')}
                  </Pill>
                </SelectorGroup>

                <SelectorGroup>
                  <SelectorLabel>{t('quest.label_linked_chapter')}</SelectorLabel>
                  <Select id="quest-linked-season" {...register('linkedSeasonId')}>
                    <option value="">{t('quest.option_no_link')}</option>
                    {linkableSeasons.map((season) => (
                      <option key={season.id} value={season.id}>
                        {season.name}
                      </option>
                    ))}
                  </Select>
                </SelectorGroup>
              </SelectorRow>

              <DateRow>
                <SelectorLabel>{t('quest.label_unlock_time')}</SelectorLabel>
                <QuickDateButton type="button" onClick={() => setValue('unlockTime', shiftDateByDays(0), { shouldDirty: true })}>{t('task.quick_date_today')}</QuickDateButton>
                <QuickDateButton type="button" onClick={() => setValue('unlockTime', shiftDateByDays(1), { shouldDirty: true })}>{t('task.quick_date_tomorrow')}</QuickDateButton>
                <QuickDateButton type="button" onClick={() => setValue('unlockTime', '', { shouldDirty: true })}>{t('task.quick_date_clear')}</QuickDateButton>
                <DatePicker
                  size="sm"
                  value={watchedUnlockTime || ''}
                  onChange={(iso) => {
                    setValue('unlockTime', iso, { shouldDirty: true });
                    if (durationError) setDurationError('');
                  }}
                  ariaLabel="Quest unlock date"
                />
              </DateRow>

              <DateRow>
                <SelectorLabel>{t('quest.label_deadline')}</SelectorLabel>
                <QuickDateButton type="button" onClick={() => setValue('deadline', shiftDateByDays(3), { shouldDirty: true })}>{t('task.quick_date_3days')}</QuickDateButton>
                <QuickDateButton type="button" onClick={() => setValue('deadline', shiftDateByDays(7), { shouldDirty: true })}>+7d</QuickDateButton>
                <QuickDateButton type="button" onClick={() => setValue('deadline', shiftDateByDays(14), { shouldDirty: true })}>+14d</QuickDateButton>
                <QuickDateButton type="button" onClick={() => setValue('deadline', '', { shouldDirty: true })}>{t('task.quick_date_clear')}</QuickDateButton>
                <DatePicker
                  size="sm"
                  value={watchedDeadline || ''}
                  onChange={(iso) => {
                    setValue('deadline', iso, { shouldDirty: true });
                    if (durationError) setDurationError('');
                  }}
                  ariaLabel="Quest deadline"
                />
              </DateRow>

              <FormGroup>
                <SelectorLabel>{t('reward.label')}</SelectorLabel>
                <CompactInput
                  id="quest-reward"
                  placeholder={t('reward.placeholder')}
                  {...register('reward')}
                />
              </FormGroup>
            </FormCol>

            {/* FOOTER spans both columns */}
            <FormFooter>
              {durationError && <ValidationErrorText>{durationError}</ValidationErrorText>}
              <ButtonRow>
                <Button type="button" onClick={lifecycle.requestClose}>
                  {t('common.cancel')}
                </Button>
                <Button type="submit" $variant="primary" disabled={!watchedTitle?.trim()}>
                  {quest ? t('quest.btn_save') : t('quest.btn_create')}
                </Button>
              </ButtonRow>
            </FormFooter>
          </FormGrid>
        </FormBody>
      </Form>
      <ConfirmModal
        isOpen={lifecycle.showConfirm}
        onClose={lifecycle.forceClose}
        onConfirm={() => {
          lifecycle.cancelConfirm();
          submitWithValidation();
        }}
        title={t('task.leave_confirm_title')}
        message={t('task.leave_confirm_message')}
        cancelText={t('task.leave_confirm_close')}
        confirmText={t('common.save')}
      />
    </Modal>
  );
}

export default QuestFormModal;
