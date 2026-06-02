/**
 * TaskItem Component
 * Individual task card with all task information and actions.
 * Styled-components live in ./TaskItem.styles.ts; pure helpers in
 * ./TaskItem.utils.ts.
 */

import { useEffect, useState } from 'react';
import type { CustomTask } from '../../../types/task';
import { useGameStore } from '../../../stores';
import { selectQuests, selectActiveSeasons } from '../../../stores/selectors';
import { getChecklistStats, isChecklistComplete } from '../../../lib/progress-utils';
import { PixelProgressBar } from '../../../components/PixelProgressBar';
import { useTranslation } from '../../../lib/i18n/useTranslation';
import { DatePicker } from '../../../components/ui/DatePicker';
import { QuickDateButton } from '../../../components/form';
import { getTaskQuadrant } from '../../../lib/task-quadrant';
import {
  CATEGORY_COLOR,
  calculateUrgency,
} from './TaskItem.utils';
import { getEffectiveQuestStatus, getEffectiveSeasonStatus } from '../../../lib/hierarchy-status';
import {
  ActionButton,
  ActionRow,
  CardWrapper,
  CategoryBadge,
  Checkbox,
  ChecklistContainer,
  ChecklistItemLabel,
  ChecklistItemText,
  ChecklistItems,
  CollapseButton,
  ChecklistTitle,
  ControlsRow,
  DeadlineText,
  Description,
  InlineLinkSlot,
  LinkBadge,
  LinkSelect,
  RowLinkSlot,
  PinButton,
  PomodoroCount,
  QuadrantBadge,
  QuickEditGroup,
  QuickEditLabel,
  QuickEditRow,
  QuickEditSelect,
  QuickPomodoroButton,
  SmallBadge,
  TaskHeader,
  TaskMeta,
  TaskTitle,
  TimeHint,
  TitleColumn,
} from './TaskItem.styles';
import { toDateKey } from '../../../stores/helpers/date-utils';

interface TaskItemProps {
  task: CustomTask;
  onComplete: (id: string) => void;
  onEdit: (task: CustomTask) => void;
  onDelete: (id: string) => void;
  onArchive: (id: string) => void;
  onPin?: (id: string) => void;
  onStartPomodoro?: (task: CustomTask) => void;
  onStart?: (id: string) => void;
  onConvertToQuest?: (id: string) => void;
  onQuickUpdate?: (id: string, updates: Partial<CustomTask>) => void;
  onDoDComplete?: (task: CustomTask) => void; // Called when all DoD items are checked
  compact?: boolean;
  /** When true, renders an Eisenhower Q1/Q2/Q3 prefix badge before the task name. */
  showQuadrant?: boolean;
}

export function TaskItem({
  task,
  onComplete,
  onEdit,
  onDelete,
  onArchive,
  onPin,

  onStartPomodoro,
  onConvertToQuest,
  onQuickUpdate,
  onDoDComplete,
  compact: _compact = false,
  showQuadrant = false,
}: TaskItemProps) {
  const { t } = useTranslation();
  // Note: _compact is kept for API compatibility but all tasks now default to collapsed
  // Default to collapsed (false), expand only if explicitly not compact
  const [isExpanded, setIsExpanded] = useState(false);
  const [localDeadline, setLocalDeadline] = useState(task.deadline || '');

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sync prop to local state for controlled editing
    setLocalDeadline(task.deadline || '');
  }, [task.deadline]);

  const toggleExpanded = () => setIsExpanded(!isExpanded);

  // Handle quick edit updates
  const handleQuickUpdate = (updates: Partial<CustomTask>) => {
    if (onQuickUpdate) {
      onQuickUpdate(task.id, updates);
    }
  };

  const urgency = calculateUrgency(task.deadline);
  const isOverdue = urgency === 'urgent';

  // Right-aligned "Category · Nm" tag — resolves category transitively
  // through whichever linked entity the task carries (season directly,
  // chapter -> season, or quest -> chapter -> season).
  const seasons = useGameStore(selectActiveSeasons);
  const mainQuests = useGameStore(selectQuests);
  const linkedSeason = (() => {
    if (task.linkedSeasonId) {
      return seasons.find((s) => s.id === task.linkedSeasonId);
    }
    if (task.linkedMainQuestId) {
      const quest = mainQuests.find((q) => q.id === task.linkedMainQuestId);
      if (quest?.seasonId) {
        return seasons.find((s) => s.id === quest.seasonId);
      }
    }
    return undefined;
  })();
  const categoryKey = linkedSeason?.category?.toLowerCase() || null;
  const categoryLabel = categoryKey
    ? categoryKey.charAt(0).toUpperCase() + categoryKey.slice(1)
    : null;
  const categoryColor = categoryKey ? CATEGORY_COLOR[categoryKey] : undefined;
  const timeMin = task.estimatedCosts?.time;


  // Get link text (fallback display when inline picker isn't wired)
  let linkText = '';
  if (task.linkType === 'mainQuest' && task.linkedMainQuestId) {
    linkText = t('task.item.link_quest');
  } else if (task.linkType === 'season' && task.linkedSeasonId) {
    linkText = t('task.item.link_season');
  } else {
    linkText = t('task.item.link_none');
  }

  // Inline link-picker option lists. Match TaskFormModal's filter (active+paused
  // quests, active seasons) but always include the currently-linked entity so
  // the picker can render its label even if it would otherwise be filtered out.
  const questOptions = mainQuests.filter((q) => {
    const status = getEffectiveQuestStatus(q, seasons);
    return status === 'active' || status === 'paused' || q.id === task.linkedMainQuestId;
  });
  const seasonOptions = seasons.filter(
    (s) => getEffectiveSeasonStatus(s) === 'active' || s.id === task.linkedSeasonId,
  );

  const currentLinkValue =
    task.linkType === 'mainQuest' && task.linkedMainQuestId
      ? `q:${task.linkedMainQuestId}`
      : task.linkType === 'season' && task.linkedSeasonId
        ? `s:${task.linkedSeasonId}`
        : '';

  // Keep option labels short so the closed select doesn't stretch the card.
  const truncateLink = (name: string, max = 15) =>
    name.length > max ? name.slice(0, max) + '…' : name;

  const handleLinkChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const v = e.target.value;
    if (!v) {
      onQuickUpdate?.(task.id, { linkType: 'none' });
    } else if (v.startsWith('q:')) {
      onQuickUpdate?.(task.id, { linkType: 'mainQuest', linkedMainQuestId: v.slice(2) });
    } else if (v.startsWith('s:')) {
      onQuickUpdate?.(task.id, { linkType: 'season', linkedSeasonId: v.slice(2) });
    }
  };

  const handleComplete = (e: React.MouseEvent) => {
    e.stopPropagation();
    onComplete(task.id);
  };

  // Rendered in two slots — inline next to the title in the wide list
  // view and on its own row in the narrow matrix views. Each instance
  // needs its own id/name to keep the DOM unique and to satisfy the
  // "form field missing identifier" a11y/devtools warning.
  const renderLinkPicker = (slot: 'inline' | 'row') =>
    onQuickUpdate ? (
      <LinkSelect
        id={`task-link-${slot}-${task.id}`}
        name={`task-link-${slot}-${task.id}`}
        value={currentLinkValue}
        onChange={handleLinkChange}
        aria-label={t('task.item.link_none')}
      >
        <option value="">{t('task.item.link_none')}</option>
        {questOptions.length > 0 && (
          <optgroup label={t('task.item.link_optgroup_quests')}>
            {questOptions.map((q) => (
              <option key={q.id} value={`q:${q.id}`} title={q.title}>
                🎯 {truncateLink(q.title)}
              </option>
            ))}
          </optgroup>
        )}
        {seasonOptions.length > 0 && (
          <optgroup label={t('task.item.link_optgroup_seasons')}>
            {seasonOptions.map((s) => (
              <option key={s.id} value={`s:${s.id}`} title={s.name}>
                📜 {truncateLink(s.name)}
              </option>
            ))}
          </optgroup>
        )}
      </LinkSelect>
    ) : (
      <LinkBadge onClick={() => onEdit(task)}>{linkText}</LinkBadge>
    );

  return (
    <CardWrapper data-date-anchor $completed={task.completed} $overdue={isOverdue && !task.completed}>
      <TaskHeader>
        <Checkbox
          $checked={task.completed}
          onClick={handleComplete}
          aria-label={task.completed ? t('task.item.mark_incomplete') : t('task.item.mark_complete')}
        >
          {task.completed && '✓'}
        </Checkbox>
        {onPin && (
          <PinButton $pinned={!!task.pinned} onClick={() => onPin(task.id)} title={task.pinned ? t('task.item.unpin') : t('task.item.pin')}>
            📌
          </PinButton>
        )}
        <TitleColumn>
          <TaskTitle $completed={task.completed} onClick={() => onEdit(task)}>
            {showQuadrant && !task.completed && (() => {
              const q = getTaskQuadrant(task);
              return q <= 3 ? <QuadrantBadge $q={q}>Q{q}</QuadrantBadge> : null;
            })()}
            {task.name}
          </TaskTitle>
          {(categoryLabel || timeMin) && (
            <TaskMeta>
              {categoryLabel && categoryColor && (
                <CategoryBadge $color={categoryColor}>{categoryLabel}</CategoryBadge>
              )}
              {timeMin ? <TimeHint>{timeMin}m</TimeHint> : null}
            </TaskMeta>
          )}
          {/* Always render in list view (the InlineLinkSlot CSS keeps it
              hidden in narrow matrix views, where the RowLinkSlot below
              gates on isExpanded). */}
          <InlineLinkSlot>{renderLinkPicker('inline')}</InlineLinkSlot>
        </TitleColumn>
        {!task.completed && onStartPomodoro && (
          <QuickPomodoroButton onClick={() => onStartPomodoro(task)}>
            🍅
          </QuickPomodoroButton>
        )}
        {task.pomodoroCount && task.pomodoroCount > 0 && (
          <PomodoroCount>🍅 x{task.pomodoroCount}</PomodoroCount>
        )}
        {task.status === 'in_progress' && !task.completed && (
          <SmallBadge $bg="rgba(59, 130, 246, 0.15)" $border="#3b82f6">{t('task.item.status_in_progress')}</SmallBadge>
        )}
        <CollapseButton onClick={toggleExpanded}>
          {isExpanded ? t('task.item.collapse') : t('task.item.expand')}
        </CollapseButton>
      </TaskHeader>

      {isExpanded && (
        <>
          {task.context && (
            <div style={{ marginTop: '4px', marginBottom: '4px' }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 600, color: '#6b7280' }}>{t('task.item.label_context')}</div>
              <Description>{task.context}</Description>
            </div>
          )}

          {task.description && !task.context && <Description>{task.description}</Description>}

          {task.motivation && (
            <div style={{ marginBottom: '4px', background: 'rgba(34, 197, 94, 0.05)', padding: '4px 6px', borderRadius: '4px', borderLeft: '2px solid #22c55e' }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 600, color: '#16a34a' }}>{t('task.item.label_motivation')}</div>
              <div style={{ fontSize: '0.8rem', color: '#14532d' }}>{task.motivation}</div>
            </div>
          )}

          {task.checklist && task.checklist.length > 0 && (
            <ChecklistContainer>
              <ChecklistTitle>
                {t('task.item.label_dod')}
              </ChecklistTitle>

              {/* Pixel Art Progress Bar */}
              {(() => {
                const stats = getChecklistStats(task.checklist);
                return (
                  <PixelProgressBar
                    value={stats.completed}
                    max={stats.total}
                    size="small"
                    showLabel={true}
                    label={`${stats.completed}/${stats.total} ${t('task.item.dod_completed')}`}
                  />
                );
              })()}

              <ChecklistItems>
                {task.checklist.map((item) => (
                  <ChecklistItemLabel key={item.id} htmlFor={`checklist-item-${task.id}-${item.id}`}>
                    <input
                      id={`checklist-item-${task.id}-${item.id}`}
                      name={`checklist-item-${task.id}-${item.id}`}
                      autoComplete="off"
                      type="checkbox"
                      checked={item.completed}
                      onChange={(e) => {
                        if (onQuickUpdate) {
                          const newChecklist = task.checklist!.map(i =>
                            i.id === item.id ? { ...i, completed: e.target.checked } : i
                          );
                          onQuickUpdate(task.id, { checklist: newChecklist });

                          // Check if all items are now complete
                          if (isChecklistComplete(newChecklist) && onDoDComplete) {
                            // Delay to let state update first
                            setTimeout(() => {
                              onDoDComplete({ ...task, checklist: newChecklist });
                            }, 100);
                          }
                        }
                      }}
                      style={{ marginTop: '3px' }}
                    />
                    <ChecklistItemText $completed={item.completed}>
                      {item.text}
                    </ChecklistItemText>
                  </ChecklistItemLabel>
                ))}
              </ChecklistItems>
            </ChecklistContainer>
          )}

          <RowLinkSlot>{renderLinkPicker('row')}</RowLinkSlot>

          <ControlsRow>
          {onQuickUpdate && (
            <QuickEditRow>
              <QuickEditGroup>
                <label
                  htmlFor={`task-important-${task.id}`}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', cursor: 'pointer', fontSize: '0.8rem' }}
                >
                  <input
                    id={`task-important-${task.id}`}
                    name={`task-important-${task.id}`}
                    type="checkbox"
                    checked={task.important}
                    onChange={(e) => onQuickUpdate?.(task.id, { important: e.target.checked })}
                  />
                  {task.important ? '⭐' : '○'}
                </label>
              </QuickEditGroup>
              <QuickEditGroup>
                <QuickEditLabel htmlFor={`task-effort-${task.id}`}>{t('task.item.quick_effort')}</QuickEditLabel>
                <QuickEditSelect
                  id={`task-effort-${task.id}`}
                  name={`effort-${task.id}`}
                  value={task.effort || 'medium'}
                  onChange={(e) => handleQuickUpdate({ effort: e.target.value as typeof task.effort })}
                >
                  <option value="quick">{t('task.item.effort_quick')}</option>
                  <option value="medium">{t('task.item.effort_medium')}</option>
                  <option value="long">{t('task.item.effort_long')}</option>
                </QuickEditSelect>
              </QuickEditGroup>
              <QuickEditGroup>
                <QuickEditSelect
                  id={`task-type-${task.id}`}
                  name={`taskType-${task.id}`}
                  aria-label={t('task.item.quick_type')}
                  value={task.taskType || 'creative'}
                  onChange={(e) => handleQuickUpdate({ taskType: e.target.value as typeof task.taskType })}
                >
                  <option value="creative">{t('task.item.type_creative')}</option>
                  <option value="tax">{t('task.item.type_tax')}</option>
                  <option value="maintenance">{t('task.item.type_maintenance')}</option>
                </QuickEditSelect>
              </QuickEditGroup>
            </QuickEditRow>
          )}

          {onQuickUpdate && (
            <QuickEditRow>
              <QuickEditGroup>
                <QuickEditLabel as="span">{t('task.item.quick_deadline')}</QuickEditLabel>
                <QuickDateButton
                  type="button"
                  onClick={() => {
                    const today = toDateKey(new Date());
                    setLocalDeadline(today);
                    handleQuickUpdate({ deadline: today });
                  }}
                >
                  {t('task.quick_date_today')}
                </QuickDateButton>
                <QuickDateButton
                  type="button"
                  onClick={() => {
                    const d = new Date();
                    d.setDate(d.getDate() + 1);
                    const tomorrow = toDateKey(d);
                    setLocalDeadline(tomorrow);
                    handleQuickUpdate({ deadline: tomorrow });
                  }}
                >
                  {t('task.quick_date_tomorrow')}
                </QuickDateButton>
                <DatePicker
                  size="sm"
                  value={localDeadline}
                  ariaLabel="Task deadline"
                  onChange={(iso) => {
                    setLocalDeadline(iso);
                    handleQuickUpdate({ deadline: iso || undefined });
                  }}
                />
              </QuickEditGroup>
            </QuickEditRow>
          )}

          </ControlsRow>

          {!onQuickUpdate && task.deadline && (
            <DeadlineText $urgent={isOverdue}>
              📅 {task.deadline}
              {isOverdue && ` ${t('task.item.overdue')}`}
            </DeadlineText>
          )}

          <ActionRow>

            {!task.completed && onConvertToQuest && (
              <ActionButton onClick={() => onConvertToQuest(task.id)} title={t('task.item.btn_convert_quest')}>
                {t('task.item.btn_convert_quest')}
              </ActionButton>
            )}
            <ActionButton onClick={() => onArchive(task.id)} $variant="warning">
              {t('task.item.btn_archive')}
            </ActionButton>
            <ActionButton onClick={() => onDelete(task.id)} $variant="danger">
              {t('task.item.btn_delete')}
            </ActionButton>
          </ActionRow>
        </>
      )}

    </CardWrapper>
  );
}

export default TaskItem;
