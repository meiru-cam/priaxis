/**
 * QuestPage Component
 * Main page for quest (副本) management
 */

import { useState, useCallback, useMemo, useEffect } from 'react';
import styled from 'styled-components';
import { useTranslation } from '../../lib/i18n/useTranslation';
import { useGameStore, useUIStore } from '../../stores';
import { selectTasks, selectArchivedTasks, selectQuests, selectArchivedQuests, selectActiveSeasons } from '../../stores/selectors';
import { Button, ConfirmModal } from '../../components/ui';
import { QuestList } from './components/QuestList';
import { QuestFormModal } from './components/QuestFormModal';
import { QuestReviewModal, type QuestReviewData } from './components/QuestReviewModal';
import { TaskFormModal } from '../daily/components/TaskFormModal';
import type { MainQuest, LifecycleStatus, CustomTask } from '../../types/task';
import { getEffectiveQuestStatus } from '../../lib/hierarchy-status';
import { getCalendarDayDiff, getRemainingDaysForDate, shiftLocalDateString } from '../../lib/date-utils';

const PageContainer = styled.div`
  max-width: 1400px;
  margin: 0 auto;
`;

const PageHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 24px;
  flex-wrap: wrap;
  gap: 16px;
`;

const PageTitle = styled.h2`
  margin: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: ${({ theme }) => theme.typography.sizes['2xl']};
  color: ${({ theme }) => theme.colors.text.primary};
`;

const HeaderActions = styled.div`
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  align-items: center;
`;

const HeaderFilterGroup = styled.div`
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
`;

const StatsRow = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
  gap: 10px;
  margin-bottom: 16px;
`;

const StatCard = styled.div`
  background: ${({ theme }) => theme.colors.bg.card};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: 10px;
  padding: 12px;
  text-align: center;
`;

const StatValue = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes['2xl']};
  font-weight: 700;
  color: ${({ theme }) => theme.colors.text.primary};
`;

const StatLabel = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.tertiary};
  margin-top: 3px;
`;

const FilterButton = styled.button<{ $active: boolean }>`
  padding: 8px 16px;
  border: 1px solid ${({ theme, $active }) =>
    $active ? theme.colors.accent.purple : theme.colors.border.secondary};
  border-radius: 20px;
  background: ${({ $active }) =>
    $active ? 'rgba(139, 92, 246, 0.1)' : 'transparent'};
  color: ${({ theme, $active }) =>
    $active ? theme.colors.accent.purple : theme.colors.text.secondary};
  cursor: pointer;
  transition: all 0.2s ease;
  font-size: ${({ theme }) => theme.typography.sizes.sm};

  &:hover {
    border-color: ${({ theme }) => theme.colors.accent.purple};
  }
`;


type FilterType = 'all' | 'important';

export function QuestPage() {
  // Store state
  const mainQuests = useGameStore(selectQuests);
  const archivedMainQuests = useGameStore(selectArchivedQuests);
  const activeSeasons = useGameStore(selectActiveSeasons);
  const customTasks = useGameStore(selectTasks);
  const archivedTasks = useGameStore(selectArchivedTasks);

  // Store actions
  const addQuest = useGameStore((s) => s.addQuest);
  const updateQuest = useGameStore((s) => s.updateQuest);
  const deleteQuest = useGameStore((s) => s.deleteQuest);
  const addTask = useGameStore((s) => s.addTask);

  // Local state
  const [filter, setFilter] = useState<FilterType>('all');
  // Modal state
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingQuest, setEditingQuest] = useState<MainQuest | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deletingQuestId, setDeletingQuestId] = useState<string | null>(null);

  const { t } = useTranslation();
  const aiIntent = useUIStore((s) => s.aiIntent);
  const consumeAIIntent = useUIStore((s) => s.consumeAIIntent);

  // Task form modal state
  const [isTaskFormOpen, setIsTaskFormOpen] = useState(false);
  const [creatingTaskForQuestId, setCreatingTaskForQuestId] = useState<string | null>(null);

  // Quest review modal state
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [completingQuest, setCompletingQuest] = useState<MainQuest | null>(null);

  // Calculate stats. avgProgress is the mean over active quests only,
  // computed from each quest's linked tasks (active + archived) so completed
  // tasks that have been archived still count toward the quest's progress.
  const { activeCount, pausedCount, completedCount, avgProgress } = useMemo(() => {
    let active = 0, paused = 0, completed = 0;
    let activeProgressSum = 0;
    const allTasks = [...customTasks, ...archivedTasks];
    for (const q of mainQuests) {
      const status = getEffectiveQuestStatus(q, activeSeasons);
      if (status === 'active') {
        active++;
        const linked = allTasks.filter((t) => t.linkedMainQuestId === q.id);
        const questProgress = linked.length > 0
          ? Math.round((linked.filter((t) => t.completed).length / linked.length) * 100)
          : q.progress;
        activeProgressSum += questProgress;
      }
      else if (status === 'paused') paused++;
      else if (status === 'completed') completed++;
    }
    return {
      activeCount: active,
      pausedCount: paused,
      completedCount: completed,
      avgProgress: active > 0 ? Math.round(activeProgressSum / active) : 0,
    };
  }, [mainQuests, activeSeasons, customTasks, archivedTasks]);

  // Filter quests
  const filteredQuests = mainQuests.filter((quest) => {
    if (filter === 'all') return true;
    return quest.important === true;
  });

  // Create linked tasks map for quests (include archived tasks)
  const linkedTasksMap = useMemo(() => {
    const map: Record<string, CustomTask[]> = {};
    const allTasks = [...customTasks, ...archivedTasks];
    allTasks.forEach((task) => {
      if (task.linkType === 'mainQuest' && task.linkedMainQuestId) {
        if (!map[task.linkedMainQuestId]) {
          map[task.linkedMainQuestId] = [];
        }
        map[task.linkedMainQuestId].push(task);
      }
    });
    return map;
  }, [customTasks, archivedTasks]);

  // Handlers
  const handleOpenAddModal = () => {
    setEditingQuest(null);
    setIsFormModalOpen(true);
  };

  const handleEditQuest = (quest: MainQuest) => {
    setEditingQuest(quest);
    setIsFormModalOpen(true);
  };

  useEffect(() => {
    if (!aiIntent || aiIntent.mode !== 'edit' || aiIntent.target?.entityType !== 'quest') return;
    const targetQuest = mainQuests.find((item) => item.id === aiIntent.target?.entityId)
      || archivedMainQuests.find((item) => item.id === aiIntent.target?.entityId);
    if (!targetQuest) return;
    setEditingQuest(targetQuest);
    setIsFormModalOpen(true);
    consumeAIIntent();
  }, [aiIntent, mainQuests, archivedMainQuests, consumeAIIntent]);

  const handleFormSubmit = (questData: Partial<MainQuest>) => {
    if (editingQuest) {
      updateQuest(editingQuest.id, questData);
    } else {
      addQuest(questData as Omit<MainQuest, 'id' | 'createdAt'>);
    }
  };

  const handleUpdateDates = useCallback((id: string, updates: { unlockTime?: string; deadline?: string }) => {
    updateQuest(id, updates);
  }, [updateQuest]);

  const handleStatusChange = useCallback((id: string, status: LifecycleStatus) => {
    // If completing, show review modal first
    if (status === 'completed') {
      const quest = mainQuests.find((q) => q.id === id);
      if (quest) {
        setCompletingQuest(quest);
        setIsReviewModalOpen(true);
        return; // Don't update status yet - will be done after review
      }
    }

    const quest = mainQuests.find((q) => q.id === id);
    const updates: Partial<MainQuest> = { status };
    if (status === 'paused' && quest) {
      updates.pauseInfo = {
        reason: '',
        pausedAt: new Date().toISOString(),
        progressSnapshot: quest.progress,
        remainingDays: getRemainingDaysForDate(quest.deadline),
      };
    } else if (status === 'active' && quest?.status === 'paused' && quest.pauseInfo) {
      const pausedDays = getCalendarDayDiff(new Date(quest.pauseInfo.pausedAt), new Date());
      if (quest.deadline && pausedDays > 0) {
        updates.deadline = shiftLocalDateString(quest.deadline, pausedDays);
      }
      updates.pauseInfo = undefined;
    }
    updateQuest(id, updates);
  }, [mainQuests, updateQuest]);

  const handleReviewSubmit = useCallback((reviewData: QuestReviewData) => {
    if (completingQuest) {
      updateQuest(completingQuest.id, {
        status: 'completed',
        completedAt: new Date().toISOString(),
        // Store review data in quest metadata
        review: reviewData.review || undefined,
        reviewSatisfaction: reviewData.satisfaction,
        reviewDetails: reviewData.reviewDetails,
      });
    }
  }, [completingQuest, updateQuest]);

  const handleDeleteClick = (id: string) => {
    setDeletingQuestId(id);
    setIsDeleteModalOpen(true);
  };

  const handleConfirmDelete = () => {
    if (deletingQuestId) {
      deleteQuest(deletingQuestId);
      setDeletingQuestId(null);
    }
    setIsDeleteModalOpen(false);
  };

  // Task handlers
  const handleAddTask = (questId: string) => {
    setCreatingTaskForQuestId(questId);
    setIsTaskFormOpen(true);
  };

  const handleTaskFormSubmit = (taskData: Partial<CustomTask>) => {
    addTask(taskData as Omit<CustomTask, 'id' | 'createdAt' | 'completed'>);
    setIsTaskFormOpen(false);
    setCreatingTaskForQuestId(null);
  };

  // Quick edit handlers
  const handleUpdateImportance = useCallback((id: string, important: boolean) => {
    updateQuest(id, { important });
  }, [updateQuest]);

  const handleUpdateLinkedSeason = useCallback((id: string, seasonId: string | undefined) => {
    updateQuest(id, { seasonId });
  }, [updateQuest]);

  return (
    <PageContainer>
      <PageHeader>
        <PageTitle>
          🎯 {t('quest.title')}
        </PageTitle>

        <HeaderActions>
          <HeaderFilterGroup>
            <FilterButton $active={filter === 'all'} onClick={() => setFilter('all')}>
              {t('quest.filter_all')}
            </FilterButton>
            <FilterButton $active={filter === 'important'} onClick={() => setFilter('important')}>
              {t('quest.filter_high')}
            </FilterButton>
          </HeaderFilterGroup>
          <Button onClick={handleOpenAddModal}>
            ➕ {t('quest.create_btn')}
          </Button>
        </HeaderActions>
      </PageHeader>

      <StatsRow>
        <StatCard>
          <StatValue>{activeCount}</StatValue>
          <StatLabel>{t('quest.stat_active')}</StatLabel>
        </StatCard>
        <StatCard>
          <StatValue>{pausedCount}</StatValue>
          <StatLabel>{t('quest.stat_paused')}</StatLabel>
        </StatCard>
        <StatCard>
          <StatValue>{completedCount}</StatValue>
          <StatLabel>{t('quest.stat_completed')}</StatLabel>
        </StatCard>
        <StatCard>
          <StatValue>{avgProgress}%</StatValue>
          <StatLabel>{t('quest.stat_avg_progress')}</StatLabel>
        </StatCard>
      </StatsRow>

      <QuestList
        quests={filteredQuests}
        linkedTasksMap={linkedTasksMap}
        seasons={activeSeasons}
        onEdit={handleEditQuest}
        onDelete={handleDeleteClick}
        onStatusChange={handleStatusChange}
        onAddTask={handleAddTask}
        onUpdateDates={handleUpdateDates}
        onUpdateImportance={handleUpdateImportance}
        onUpdateLinkedSeason={handleUpdateLinkedSeason}
        emptyMessage={t('quest.empty')}
      />


      {/* Modals */}
      <QuestFormModal
        key={editingQuest?.id ?? 'new'}
        isOpen={isFormModalOpen}
        onClose={() => {
          setIsFormModalOpen(false);
          setEditingQuest(null);
        }}
        onSubmit={handleFormSubmit}
        quest={editingQuest}
        seasons={activeSeasons}
        linkedTasks={editingQuest ? linkedTasksMap[editingQuest.id] : undefined}
      />

      <ConfirmModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={handleConfirmDelete}
        title={t('quest.delete_title')}
        message={t('quest.delete_confirm')}
        confirmText={t('quest.delete_btn')}
        variant="danger"
      />

      <TaskFormModal
        isOpen={isTaskFormOpen}
        onClose={() => {
          setIsTaskFormOpen(false);
          setCreatingTaskForQuestId(null);
        }}
        onSubmit={handleTaskFormSubmit}
        task={null}
        mainQuests={mainQuests}
        seasons={activeSeasons}
        defaultLinkType="mainQuest"
        defaultLinkedMainQuestId={creatingTaskForQuestId}
      />

      <QuestReviewModal
        isOpen={isReviewModalOpen}
        onClose={() => {
          setIsReviewModalOpen(false);
          setCompletingQuest(null);
        }}
        onSubmit={handleReviewSubmit}
        quest={completingQuest}
        linkedTasks={completingQuest ? linkedTasksMap[completingQuest.id] || [] : []}
      />
    </PageContainer>
  );
}

export default QuestPage;
