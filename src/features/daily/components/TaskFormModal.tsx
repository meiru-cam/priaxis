/**
 * TaskFormModal Component
 * Modal for creating and editing tasks
 */

import { useEffect, useCallback } from 'react';
import styled from 'styled-components';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from '../../../lib/i18n/useTranslation';
import { Modal, ConfirmModal } from '../../../components/ui';
import { DatePicker } from '../../../components/ui/DatePicker';
import {
  Form,
  FormGroup,
  ButtonRow,
  FormInput as Input,
  FormSelect as Select,
  FormButton as Button,
  QuickDateButton,
} from '../../../components/form';
import { useFormModalLifecycle } from '../../../hooks/useFormModalLifecycle';
import { useSaveShortcut } from '../../../hooks/useSaveShortcut';
import type { CustomTask, MainQuest, Season, LinkType, Effort } from '../../../types/task';
import { EFFORT_CONFIG } from '../../../constants/task';
import { getEffectiveQuestStatus, getEffectiveSeasonStatus } from '../../../lib/hierarchy-status';
import { toDateKey } from '../../../stores/helpers/date-utils';

interface TaskFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (task: Partial<CustomTask>) => void;
  task?: CustomTask | null;
  mainQuests?: MainQuest[];
  seasons?: Season[];
  defaultLinkType?: LinkType;
  defaultLinkedMainQuestId?: string | null;
}

const taskFormSchema = z.object({
  name: z.string().trim().min(1),
  taskType: z.enum(['creative', 'tax', 'maintenance']),
  effort: z.enum(['quick', 'medium', 'long']),
  linkType: z.enum(['none', 'season', 'mainQuest']),
  linkedMainQuestId: z.string(),
  linkedSeasonId: z.string(),
  deadline: z.string(),
  important: z.boolean(),
});

type TaskFormValues = z.infer<typeof taskFormSchema>;

// ==================== Compact selector styles ====================

const SelectorRow = styled.div`
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  align-items: flex-start;
`;

const SelectorGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const SelectorLabel = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
  font-weight: 500;
`;

const PillRow = styled.div`
  display: flex;
  gap: 4px;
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
  border-radius: 14px;
  padding: 4px 10px;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  cursor: pointer;
  transition: all 0.15s ease;
  white-space: nowrap;
`;

const LinkDropdown = styled.div`
  margin-top: 8px;
`;

const DeadlineSection = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
`;

const FormBody = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 4px 0;
`;

const buildDefaultValues = (params: {
  task?: CustomTask | null;
  defaultLinkType?: LinkType;
  defaultLinkedMainQuestId?: string | null;
}): TaskFormValues => {
  const { task, defaultLinkType, defaultLinkedMainQuestId } = params;

  // Legacy 'chapter' linkType (now removed) is collapsed to 'season'.
  const normalizeLinkType = (lt?: LinkType): 'none' | 'season' | 'mainQuest' => {
    if (lt === 'mainQuest') return 'mainQuest';
    if (lt === 'season' || lt === 'chapter') return 'season';
    return 'none';
  };

  if (task) {
    return {
      name: task.name || '',
      taskType: task.taskType || 'tax',
      effort: task.effort || 'quick',
      linkType: normalizeLinkType(task.linkType),
      linkedMainQuestId: task.linkedMainQuestId || '',
      linkedSeasonId: task.linkedSeasonId || '',
      deadline: task.deadline || '',
      important: task.important ?? false,
    };
  }

  return {
    name: '',
    taskType: 'tax',
    effort: 'quick',
    linkType: normalizeLinkType(defaultLinkType),
    linkedMainQuestId: defaultLinkedMainQuestId || '',
    linkedSeasonId: '',
    deadline: '',
    important: false,
  };
};

export function TaskFormModal({
  isOpen,
  onClose,
  onSubmit,
  task,
  mainQuests = [],
  seasons = [],
  defaultLinkType,
  defaultLinkedMainQuestId,
}: TaskFormModalProps) {
  const isEditing = !!task;
  const { t } = useTranslation();
  const draftKey = `task-form-draft:${task?.id || 'new'}`;

  const {
    register,
    control,
    handleSubmit,
    reset,
    getValues,
    setValue,
    setFocus,
  } = useForm<TaskFormValues>({
    resolver: zodResolver(taskFormSchema),
    defaultValues: buildDefaultValues({ task, defaultLinkType, defaultLinkedMainQuestId }),
  });

  const watchedValues = useWatch({ control });
  const watchedName = useWatch({ control, name: 'name' });
  const watchedLinkType = useWatch({ control, name: 'linkType' });
  const watchedLinkedMainQuestId = useWatch({ control, name: 'linkedMainQuestId' });
  const watchedLinkedSeasonId = useWatch({ control, name: 'linkedSeasonId' });
  const watchedImportant = useWatch({ control, name: 'important' });
  const watchedEffort = useWatch({ control, name: 'effort' });
  const watchedTaskType = useWatch({ control, name: 'taskType' });
  const watchedDeadline = useWatch({ control, name: 'deadline' });

  const lifecycle = useFormModalLifecycle<TaskFormValues>({
    draftKey,
    isOpen,
    getValue: () => getValues(),
    watchedValue: watchedValues,
    validate: (raw) => {
      const base = buildDefaultValues({ task, defaultLinkType, defaultLinkedMainQuestId });
      const merged = { ...base, ...(raw as Partial<TaskFormValues>) };
      const validated = taskFormSchema.safeParse(merged);
      return validated.success ? validated.data : null;
    },
    getSnapshot: () => JSON.stringify(getValues()),
    onClose,
  });
  const { loadDraft, clearDraft, captureBaseline } = lifecycle;

  // Compute the `important` value inherited from a linked entity. Returns
  // null when no link is set or the entity can't be found. Pulled out so the
  // initial reset and the live link-change effect can share it; without this
  // the live effect mutated `important` *after* baseline capture and made the
  // form look dirty on open with a preselected quest/season.
  const inheritedImportant = useCallback(
    (linkType: LinkType, linkedMainQuestId: string, linkedSeasonId: string): boolean | null => {
      if (linkType === 'mainQuest' && linkedMainQuestId) {
        const q = mainQuests.find((item) => item.id === linkedMainQuestId);
        return q ? q.important : null;
      }
      if (linkType === 'season' && linkedSeasonId) {
        const s = seasons.find((item) => item.id === linkedSeasonId);
        return s?.important ?? true;
      }
      return null;
    },
    [mainQuests, seasons],
  );

  // Reset form when modal opens. Bakes inherited `important` into the reset
  // payload so baseline capture sees the final value — otherwise the live
  // inherit effect below would mutate `important` post-capture and flag the
  // form as dirty on open.
  useEffect(() => {
    if (!isOpen) return;

    const base = buildDefaultValues({ task, defaultLinkType, defaultLinkedMainQuestId });
    const draft = loadDraft();
    let finalDraft = draft ?? base;

    const inherited = inheritedImportant(
      finalDraft.linkType,
      finalDraft.linkedMainQuestId,
      finalDraft.linkedSeasonId,
    );
    if (inherited !== null && inherited !== finalDraft.important) {
      finalDraft = { ...finalDraft, important: inherited };
    }

    reset(finalDraft);
    captureBaseline(JSON.stringify(finalDraft));
    setTimeout(() => setFocus('name'), 0);
  }, [isOpen, task?.id, defaultLinkType, defaultLinkedMainQuestId, draftKey, reset, setFocus, captureBaseline, loadDraft, inheritedImportant]);

  // Inherit importance when the user changes the linked entity mid-edit.
  // No-ops on initial open because the reset effect already baked the same
  // value in.
  useEffect(() => {
    const next = inheritedImportant(
      watchedLinkType,
      watchedLinkedMainQuestId,
      watchedLinkedSeasonId,
    );
    if (next !== null && next !== getValues('important')) {
      setValue('important', next, { shouldDirty: true, shouldValidate: false });
    }
  }, [watchedLinkType, watchedLinkedMainQuestId, watchedLinkedSeasonId, inheritedImportant, setValue, getValues]);

  const submitForm = useCallback(
    (values: TaskFormValues) => {
      const taskData: Partial<CustomTask> = {
        name: values.name.trim(),
        taskType: values.taskType,
        effort: values.effort,
        important: values.important,
        linkType: values.linkType,
        deadline: values.deadline || undefined,
      };

      // Reset link fields, then set based on selected type
      taskData.linkedMainQuestId = undefined;
      taskData.linkedQuestId = undefined;
      taskData.linkedSeasonId = undefined;
      taskData.seasonId = undefined;

      if (values.linkType === 'mainQuest' && values.linkedMainQuestId) {
        taskData.linkedMainQuestId = values.linkedMainQuestId;
      } else if (values.linkType === 'season' && values.linkedSeasonId) {
        taskData.linkedSeasonId = values.linkedSeasonId;
        taskData.seasonId = values.linkedSeasonId;
      }

      if (task) taskData.id = task.id;

      onSubmit(taskData);
      clearDraft();
      onClose();
    },
    [task, onSubmit, onClose, clearDraft]
  );

  const submitWithValidation = useCallback(() => {
    void handleSubmit(submitForm)();
  }, [handleSubmit, submitForm]);

  useSaveShortcut(submitWithValidation, isOpen);

  const linkedSeasonRegister = register('linkedSeasonId');

  const effortOptions: Effort[] = ['quick', 'medium', 'long'];
  const taskTypes = [
    { value: 'creative' as const, label: t('task.type_creative') },
    { value: 'tax' as const, label: t('task.type_tax') },
    { value: 'maintenance' as const, label: t('task.type_maintenance') },
  ];
  const linkTypes = [
    { value: 'none' as const, label: t('task.link_none') },
    { value: 'season' as const, label: t('task.link_season') },
    { value: 'mainQuest' as const, label: t('task.link_quest') },
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={lifecycle.requestClose}
      title={isEditing ? t('task.modal_edit_title') : t('task.modal_create_title')}
      size="sm"
    >
      <Form
        onSubmit={handleSubmit(submitForm)}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
            e.preventDefault();
            submitWithValidation();
          }
        }}
      >
        <FormBody>
          {/* Title */}
          <FormGroup>
            <Input
              id="task-name"
              placeholder={t('task.placeholder_goal')}
              autoFocus
              {...register('name')}
            />
          </FormGroup>

          {/* Compact selectors: Effort + Important + Task Type */}
          <SelectorRow>
            <SelectorGroup>
              <SelectorLabel>{t('task.label_effort')}</SelectorLabel>
              <PillRow>
                {effortOptions.map((key) => (
                  <Pill
                    key={key}
                    type="button"
                    $active={watchedEffort === key}
                    onClick={() => setValue('effort', key, { shouldDirty: true })}
                  >
                    {EFFORT_CONFIG[key].icon} {t(EFFORT_CONFIG[key].labelKey)}
                  </Pill>
                ))}
              </PillRow>
            </SelectorGroup>

            <SelectorGroup>
              <SelectorLabel>{t('task.label_type')}</SelectorLabel>
              <PillRow>
                {taskTypes.map((opt) => (
                  <Pill
                    key={opt.value}
                    type="button"
                    $active={watchedTaskType === opt.value}
                    onClick={() => setValue('taskType', opt.value, { shouldDirty: true })}
                  >
                    {opt.label}
                  </Pill>
                ))}
              </PillRow>
            </SelectorGroup>

            <SelectorGroup>
              <SelectorLabel>&nbsp;</SelectorLabel>
              <Pill
                type="button"
                $active={watchedImportant}
                $variant="danger"
                onClick={() => setValue('important', !watchedImportant, { shouldDirty: true })}
              >
                {watchedImportant ? '★ ' + t('task.important_yes') : '☆ ' + t('task.important_no')}
              </Pill>
            </SelectorGroup>
          </SelectorRow>

          {/* Link type */}
          <SelectorGroup>
            <SelectorLabel>{t('task.label_link_type')}</SelectorLabel>
            <PillRow>
              {linkTypes.map((opt) => (
                <Pill
                  key={opt.value}
                  type="button"
                  $active={watchedLinkType === opt.value}
                  onClick={() => {
                    setValue('linkType', opt.value, { shouldDirty: true });
                    if (opt.value !== 'mainQuest') setValue('linkedMainQuestId', '', { shouldDirty: true });
                    if (opt.value !== 'season') {
                      setValue('linkedSeasonId', '', { shouldDirty: true });
                    }
                  }}
                >
                  {opt.label}
                </Pill>
              ))}
            </PillRow>

            {watchedLinkType === 'mainQuest' && (
              <LinkDropdown>
                <Select id="task-linked-quest" {...register('linkedMainQuestId')}>
                  <option value="">{t('task.placeholder_select_quest')}</option>
                  {mainQuests
                    .filter((q) => {
                      const status = getEffectiveQuestStatus(q, seasons);
                      return status === 'active' || status === 'paused';
                    })
                    .map((quest) => (
                      <option key={quest.id} value={quest.id}>
                        {quest.seasonId ? '📜' : '📋'} {quest.title}
                      </option>
                    ))}
                </Select>
              </LinkDropdown>
            )}

            {watchedLinkType === 'season' && (
              <LinkDropdown>
                <Select
                  id="task-linked-season"
                  {...linkedSeasonRegister}
                  onChange={(e) => {
                    linkedSeasonRegister.onChange(e);
                  }}
                >
                  <option value="">{t('task.placeholder_select_season')}</option>
                  {seasons
                    .filter((s) => getEffectiveSeasonStatus(s) === 'active')
                    .map((season) => (
                      <option key={season.id} value={season.id}>
                        📜 {season.name}
                      </option>
                    ))}
                </Select>
              </LinkDropdown>
            )}
          </SelectorGroup>

          {/* Deadline */}
          <DeadlineSection>
            <SelectorLabel>{t('task.label_deadline')}</SelectorLabel>
            <QuickDateButton type="button" onClick={() => setValue('deadline', toDateKey(new Date()), { shouldDirty: true })}>{t('task.quick_date_today')}</QuickDateButton>
            <QuickDateButton type="button" onClick={() => { const d = new Date(); d.setDate(d.getDate() + 1); setValue('deadline', toDateKey(d), { shouldDirty: true }); }}>{t('task.quick_date_tomorrow')}</QuickDateButton>
            <QuickDateButton type="button" onClick={() => { const d = new Date(); d.setDate(d.getDate() + 3); setValue('deadline', toDateKey(d), { shouldDirty: true }); }}>{t('task.quick_date_3days')}</QuickDateButton>
            <QuickDateButton type="button" onClick={() => setValue('deadline', '', { shouldDirty: true })}>{t('task.quick_date_clear')}</QuickDateButton>
            <DatePicker
              size="sm"
              value={watchedDeadline || ''}
              onChange={(iso) => setValue('deadline', iso, { shouldDirty: true })}
              ariaLabel="Task deadline"
            />
          </DeadlineSection>

          <ButtonRow>
            <Button type="button" onClick={lifecycle.requestClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" $variant="primary" disabled={!watchedName?.trim()}>
              {isEditing ? t('task.btn_save') : t('task.btn_create')}
            </Button>
          </ButtonRow>
        </FormBody>
      </Form>
      <ConfirmModal
        isOpen={lifecycle.showConfirm}
        onClose={lifecycle.forceClose}
        onConfirm={() => { lifecycle.cancelConfirm(); submitWithValidation(); }}
        title={t('task.leave_confirm_title')}
        message={t('task.leave_confirm_message')}
        cancelText={t('task.leave_confirm_close')}
        confirmText={t('common.save')}
      />
    </Modal>
  );
}

export default TaskFormModal;
