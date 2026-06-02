/**
 * QuestCard Component
 * Individual quest card with progress, status, and actions
 */

import { useState, useRef, useEffect } from 'react';
import styled, { css, useTheme } from 'styled-components';
import { PixelProgressBar } from '../../../components/PixelProgressBar';
import { Card, DateRangePicker, Badge, ImportanceBadge } from '../../../components/ui';
import type { MainQuest, LifecycleStatus, CustomTask, Season } from '../../../types/task';
import { getDeadlineStatus, formatShortDate } from '../../../lib/date-utils';
import { useTranslation } from '../../../lib/i18n/useTranslation';
import { getEffectiveQuestStatus, getEffectiveSeasonStatus, getQuestLockReason } from '../../../lib/hierarchy-status';
import { getCategoryColor } from '../../../lib/category-colors';
import { useGameStore } from '../../../stores';

function getStatusColor(theme: ReturnType<typeof useTheme>, status: LifecycleStatus, important: boolean): string {
  if (important) return theme.colors.semantic.danger;
  switch (status) {
    case 'active':
      return theme.colors.accent.purple;
    case 'paused':
      return theme.colors.semantic.warning;
    case 'completed':
      return theme.colors.semantic.success;
    case 'locked':
    default:
      return theme.colors.text.tertiary;
  }
}

function formatDeadlinePill(deadline: string): string {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const [y, m, d] = deadline.split('-').map(Number);
  const due = new Date(y, m - 1, d);
  const dayDiff = Math.floor((due.getTime() - now.getTime()) / (24 * 60 * 60 * 1000));
  const dateStr = due.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  if (dayDiff < 0) return `${dateStr} · OVERDUE`;
  if (dayDiff === 0) return `${dateStr} · today`;
  return `${dateStr} · ${dayDiff}d`;
}

interface QuestCardProps {
  quest: MainQuest;
  linkedTasks?: CustomTask[];
  seasons?: Season[];
  onEdit: (quest: MainQuest) => void;
  onDelete: (id: string) => void;
  onStatusChange: (id: string, status: LifecycleStatus) => void;
  onAddTask?: (questId: string) => void;
  onUpdateDates?: (id: string, updates: { unlockTime?: string; deadline?: string }) => void;
  onUpdateImportance?: (id: string, important: boolean) => void;
  onUpdateLinkedSeason?: (id: string, seasonId: string | undefined) => void;
  isArchived?: boolean;
}

const StripedCard = styled.div<{ $stripeColor: string; $status: LifecycleStatus }>`
  position: relative;
  background: ${({ theme }) => theme.colors.bg.card};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: 10px;
  padding: 10px 12px;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  transition: all 0.2s ease;

  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    bottom: 0;
    width: 3px;
    border-top-left-radius: 10px;
    border-bottom-left-radius: 10px;
    background: ${({ $stripeColor }) => $stripeColor};
    box-shadow: 0 0 8px ${({ $stripeColor }) => $stripeColor}88;
  }

  ${({ $status }) =>
    $status === 'locked' &&
    css`
      opacity: 0.6;
      filter: grayscale(30%);
    `}

  ${({ $status }) =>
    $status === 'completed' &&
    css`
      background: ${({ theme }) => theme.colors.bg.tertiary};
    `}

  &:hover {
    transform: translateY(-2px);
    box-shadow: ${({ theme }) => theme.shadows.md};
  }
`;

const StatusDot = styled.span<{ $color: string }>`
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: ${({ $color }) => $color};
  flex-shrink: 0;
`;

const QuestHeader = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
`;

const HeaderBadges = styled.div`
  display: flex;
  gap: 6px;
  flex-shrink: 0;
  flex-wrap: wrap;
  justify-content: flex-end;
`;

const ProgressSection = styled.div`
  margin-bottom: 8px;
`;

const BadgeDropdownWrapper = styled.div`
  position: relative;
  display: inline-block;
`;

const BadgeDropdown = styled.div`
  position: absolute;
  top: 100%;
  right: 0;
  margin-top: 4px;
  background: ${({ theme }) => theme.colors.bg.card};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: 8px;
  box-shadow: ${({ theme }) => theme.shadows.md};
  z-index: 100;
  min-width: 180px;
  overflow: hidden;
`;

const BadgeDropdownItem = styled.button<{ $active?: boolean }>`
  display: block;
  width: 100%;
  padding: 6px 10px;
  border: none;
  background: ${({ $active }) => $active ? 'rgba(139, 92, 246, 0.1)' : 'transparent'};
  color: ${({ theme }) => theme.colors.text.primary};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  text-align: left;
  cursor: pointer;
  transition: background 0.15s;

  &:hover {
    background: rgba(139, 92, 246, 0.15);
  }
`;

const MetaRow = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 8px;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
`;


const TaskList = styled.ul`
  list-style: none;
  margin: 8px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const TaskRow = styled.li`
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.secondary};
`;

const TaskDot = styled.span`
  flex-shrink: 0;
  width: 13px;
  height: 13px;
  border-radius: 3px;
  border: 1.5px solid ${({ theme }) => theme.colors.text.tertiary};
  background: transparent;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 9px;
  color: ${({ theme }) => theme.colors.text.inverse};
  &:hover {
    border-color: ${({ theme }) => theme.colors.semantic.success};
    background: ${({ theme }) => theme.colors.semantic.success}33;
  }
`;

const TaskName = styled.span.attrs({ 'aria-hidden': true })`
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const BottomStrip = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 8px -12px 0;
  padding: 6px 12px 0;
  border-top: 1px solid ${({ theme }) => theme.colors.border.primary};
`;

const RewardSlot = styled.div<{ $empty: boolean }>`
  flex: 1;
  min-width: 0;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme, $empty }) => ($empty ? 'transparent' : theme.colors.accent.gold)};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-weight: ${({ $empty }) => ($empty ? 400 : 500)};
`;

const IconBtn = styled.button<{ $variant?: 'success' | 'warning' | 'danger' }>`
  appearance: none;
  width: 26px;
  height: 26px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 6px;
  color: ${({ theme }) => theme.colors.text.tertiary};
  cursor: pointer;
  font-family: inherit;
  padding: 0;
  transition: all 0.15s ease;
  flex-shrink: 0;

  & svg {
    width: 14px;
    height: 14px;
  }

  &:hover {
    border-color: ${({ theme, $variant }) => {
      if ($variant === 'success') return `${theme.colors.semantic.success}88`;
      if ($variant === 'warning') return `${theme.colors.semantic.warning}88`;
      if ($variant === 'danger') return `${theme.colors.semantic.danger}88`;
      return theme.colors.border.secondary;
    }};
    color: ${({ theme, $variant }) => {
      if ($variant === 'success') return theme.colors.semantic.success;
      if ($variant === 'warning') return theme.colors.semantic.warning;
      if ($variant === 'danger') return theme.colors.semantic.danger;
      return theme.colors.text.primary;
    }};
    background: ${({ theme }) => theme.colors.bg.tertiary};
  }
`;

export function QuestCard({
  quest,
  linkedTasks,
  seasons = [],
  onEdit,
  onDelete,
  onStatusChange,
  onAddTask,
  onUpdateDates,
  onUpdateImportance,
  onUpdateLinkedSeason,
  isArchived = false,
}: QuestCardProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const completeTask = useGameStore((s) => s.completeTask);
  const archiveTask = useGameStore((s) => s.archiveTask);
  // Tracks in-flight task IDs to prevent double-click from firing side-effects twice.
  const completingIds = useRef(new Set<string>());
  const [showSeasonDropdown, setShowSeasonDropdown] = useState(false);
  const seasonRef = useRef<HTMLDivElement>(null);

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (seasonRef.current && !seasonRef.current.contains(e.target as Node)) {
        setShowSeasonDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Keep linked info displayable, but only allow relinking to non-archived seasons.
  const linkableSeasons = seasons.filter((s) => getEffectiveSeasonStatus(s) !== 'archived');
  const linkedSeasonInfo = seasons.find((s) => s.id === quest.seasonId);
  const effectiveStatus = getEffectiveQuestStatus(quest, seasons);
  const lockReason = getQuestLockReason(quest, seasons);
  const seasonCategory = linkedSeasonInfo?.values?.[0];
  const stripeColor = quest.important
    ? theme.colors.semantic.danger
    : seasonCategory
      ? getCategoryColor(theme, seasonCategory)
      : getStatusColor(theme, effectiveStatus, false);
  const deadlineStatus = getDeadlineStatus(quest.deadline, effectiveStatus);

  const progressDisplay =
    quest.progressType === 'custom' && quest.progressCurrent !== undefined
      ? `${quest.progressCurrent}/${quest.progressTotal || 100} ${quest.progressUnit || ''}`
      : `${quest.progress}%`;

  return (
    <StripedCard data-date-anchor data-testid="quest-card" $stripeColor={stripeColor} $status={effectiveStatus}>
      <QuestHeader>
        <StatusDot $color={stripeColor} aria-hidden="true" />
        <Card.Title
          size="sm"
          onClick={() => onEdit(quest)}
          style={{ flex: 1, minWidth: 0, cursor: 'pointer', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
        >
          {quest.title}
        </Card.Title>
        <HeaderBadges>
          <button
            type="button"
            onClick={() => onUpdateImportance?.(quest.id, !quest.important)}
            aria-label={t(quest.important ? 'quest.importance.must' : 'quest.importance.optional')}
            style={{
              padding: 0,
              border: 'none',
              background: 'transparent',
              cursor: onUpdateImportance ? 'pointer' : 'default',
            }}
          >
            <ImportanceBadge important={!!quest.important} size="sm" showLabel={false} />
          </button>
        </HeaderBadges>
      </QuestHeader>

      <ProgressSection>
        {(() => {
          const done = linkedTasks?.length
            ? linkedTasks.filter((t) => t.completed).length
            : Math.round(quest.progress / 10);
          const total = linkedTasks?.length || 10;
          const label = linkedTasks?.length
            ? `${linkedTasks.filter((t) => t.completed).length} / ${linkedTasks.length}`
            : progressDisplay;
          return <PixelProgressBar value={done} max={total} size="small" label={label} />;
        })()}
      </ProgressSection>

      <MetaRow>
        <BadgeDropdownWrapper ref={seasonRef}>
          <button
            type="button"
            onClick={() => onUpdateLinkedSeason && linkableSeasons.length > 0 && setShowSeasonDropdown(!showSeasonDropdown)}
            aria-haspopup="listbox"
            aria-expanded={showSeasonDropdown}
            disabled={!onUpdateLinkedSeason || linkableSeasons.length === 0}
            style={{ padding: 0, border: 'none', background: 'transparent', cursor: onUpdateLinkedSeason && linkableSeasons.length > 0 ? 'pointer' : 'default' }}
          >
            <Badge size="sm" variant="info">
              {linkedSeasonInfo
                ? `📜 ${linkedSeasonInfo.name.slice(0, 12)}${linkedSeasonInfo.name.length > 12 ? '...' : ''}`
                : `📜 ${t('quest.label.no_season')}`
              }
            </Badge>
          </button>
          {showSeasonDropdown && (
            <BadgeDropdown>
              <BadgeDropdownItem
                $active={!quest.seasonId}
                onClick={() => {
                  onUpdateLinkedSeason?.(quest.id, undefined);
                  setShowSeasonDropdown(false);
                }}
              >
                {t('quest.option_no_link')}
              </BadgeDropdownItem>
              {linkableSeasons.map((season) => (
                <BadgeDropdownItem
                  key={season.id}
                  $active={quest.seasonId === season.id}
                  onClick={() => {
                    onUpdateLinkedSeason?.(quest.id, season.id);
                    setShowSeasonDropdown(false);
                  }}
                >
                  {season.name.slice(0, 22)}{season.name.length > 22 ? '...' : ''}
                </BadgeDropdownItem>
              ))}
            </BadgeDropdown>
          )}
        </BadgeDropdownWrapper>
        {lockReason?.kind === 'season' && (
          <Badge size="sm" variant="default">
            🔒 {formatShortDate(lockReason.seasonStartDate)}
          </Badge>
        )}
        {quest.deadline && (
          <Badge
            size="sm"
            variant={deadlineStatus === 'red' || deadlineStatus === 'yellow' ? 'danger' : 'default'}
          >
            ⏰ {formatDeadlinePill(quest.deadline)}
          </Badge>
        )}
        {(linkedTasks?.length ?? 0) > 0 && (
          <Badge size="sm" variant="default">
            {linkedTasks!.filter((t) => t.completed).length}/{linkedTasks!.length}
          </Badge>
        )}
        <DateRangePicker
          unlockTime={quest.unlockTime}
          deadline={quest.deadline}
          deadlineStatus={deadlineStatus}
          onChange={(range) => onUpdateDates?.(quest.id, range)}
        />
      </MetaRow>

      {linkedTasks && linkedTasks.length > 0 && (() => {
        const uncompleted = linkedTasks
          .filter((t) => !t.completed)
          .sort((a, b) => {
            if (!a.deadline && !b.deadline) return 0;
            if (!a.deadline) return 1;
            if (!b.deadline) return -1;
            return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
          });
        const visible = uncompleted.slice(0, 3);
        const remaining = Math.max(0, uncompleted.length - 3);
        if (visible.length === 0) return null;

        return (
          <TaskList aria-label={t('quest.label.linked_tasks')}>
            {visible.map((task) => (
              <TaskRow key={task.id}>
                <TaskDot
                  role="checkbox"
                  aria-checked={false}
                  aria-label={task.name}
                  title={t('quest.action.complete')}
                  onClick={() => {
                    if (completingIds.current.has(task.id)) return;
                    completingIds.current.add(task.id);
                    completeTask(task.id);
                    archiveTask(task.id);
                  }}
                />
                <TaskName>{task.name}</TaskName>
              </TaskRow>
            ))}
            {remaining > 0 && (
              <TaskRow>
                <span style={{ color: 'inherit', fontStyle: 'italic', opacity: 0.6 }}>
                  ⋯ {t('quest.card.remaining_tasks').replace('{count}', remaining.toString())}
                </span>
              </TaskRow>
            )}
          </TaskList>
        );
      })()}

      <BottomStrip>
        <RewardSlot $empty={!quest.reward} title={quest.reward || ''}>
          {quest.reward ? `🪙 ${quest.reward}` : ' '}
        </RewardSlot>

        {!isArchived && onAddTask && effectiveStatus === 'active' && (
          <IconBtn type="button" onClick={() => onAddTask(quest.id)} aria-label={t('quest.action.add_task')} title={t('quest.action.add_task')}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
          </IconBtn>
        )}

        {!isArchived && effectiveStatus === 'active' && (
          <IconBtn type="button" $variant="warning" onClick={() => onStatusChange(quest.id, 'paused')} aria-label={t('quest.action.pause')} title={t('quest.action.pause')}>
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <rect x="6" y="5" width="4" height="14" />
              <rect x="14" y="5" width="4" height="14" />
            </svg>
          </IconBtn>
        )}

        {!isArchived && effectiveStatus === 'paused' && (
          <IconBtn type="button" $variant="success" onClick={() => onStatusChange(quest.id, 'active')} aria-label={t('quest.action.resume')} title={t('quest.action.resume')}>
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <polygon points="6,4 20,12 6,20" />
            </svg>
          </IconBtn>
        )}

        {((!isArchived && effectiveStatus === 'active' && quest.progress >= 100) || (isArchived && effectiveStatus !== 'completed')) && (
          <IconBtn type="button" $variant="success" onClick={() => onStatusChange(quest.id, 'completed')} aria-label={t('quest.action.complete')} title={t('quest.action.complete')}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </IconBtn>
        )}

        <IconBtn type="button" $variant="danger" onClick={() => onDelete(quest.id)} aria-label={t('quest.delete_btn')} title={t('quest.delete_btn')}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="3 6 5 6 21 6" />
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
            <line x1="10" y1="11" x2="10" y2="17" />
            <line x1="14" y1="11" x2="14" y2="17" />
          </svg>
        </IconBtn>
      </BottomStrip>
    </StripedCard>
  );
}

export default QuestCard;
