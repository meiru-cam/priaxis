import { useMemo, useState, useCallback, useEffect, useRef } from 'react';
import styled from 'styled-components';
import { useGameStore } from '../../stores';
import { selectTasks, selectQuests, selectActiveSeasons, selectCategories, selectRewardPool } from '../../stores/selectors';
import { useTranslation } from '../../lib/i18n/useTranslation';
import type { RewardSticker, RewardVerb } from '../../types/task';
import { RewardBoard } from './components/RewardBoard';
import { RewardToolbar, type VerbFilter } from './components/RewardToolbar';
import { RewardVerbChips } from './components/RewardVerbChips';
import { RewardEditModal } from './components/RewardEditModal';
import { RedeemedHistory } from './components/RedeemedHistory';

const PageContainer = styled.div`
  max-width: 1400px;
  margin: 0 auto;
`;

const Header = styled.div`
  margin-bottom: 20px;
`;

const Title = styled.h2`
  margin: 0 0 6px;
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: ${({ theme }) => theme.typography.sizes['2xl']};
  color: ${({ theme }) => theme.colors.text.primary};
`;

const Subtitle = styled.p`
  margin: 0;
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

const Hint = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.tertiary};
  margin-bottom: 8px;
`;

const FeedbackBanner = styled.div<{ $type: 'success' | 'error' }>`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  padding: 8px 12px;
  border-radius: 8px;
  margin-bottom: 8px;
  background: ${({ theme, $type }) =>
    $type === 'success' ? theme.colors.status.success.bg : theme.colors.status.danger.bg};
  color: ${({ theme, $type }) =>
    $type === 'success' ? theme.colors.status.success.text : theme.colors.status.danger.text};
  border: 1px solid ${({ theme, $type }) =>
    $type === 'success' ? theme.colors.status.success.border : theme.colors.status.danger.border};
`;

export function RewardBoardPage() {
  const { t } = useTranslation();
  const rewardPool = useGameStore(selectRewardPool);
  const redeemRewardSticker = useGameStore((s) => s.redeemRewardSticker);
  const restoreRewardSticker = useGameStore((s) => s.restoreRewardSticker);
  const deleteRewardSticker = useGameStore((s) => s.deleteRewardSticker);
  const updateRewardStickerPosition = useGameStore((s) => s.updateRewardStickerPosition);
  const updateRewardStickerData = useGameStore((s) => s.updateRewardStickerData);
  const randomizeRewardBoardLayout = useGameStore((s) => s.randomizeRewardBoardLayout);
  const customTasks = useGameStore(selectTasks) ?? [];
  const mainQuests = useGameStore(selectQuests);
  const activeSeasons = useGameStore(selectActiveSeasons);
  const categories = useGameStore(selectCategories);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [filter, setFilter] = useState<VerbFilter>('all');
  const [editingSticker, setEditingSticker] = useState<RewardSticker | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showFeedback = useCallback((type: 'success' | 'error', message: string) => {
    if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
    setFeedback({ type, message });
    feedbackTimer.current = setTimeout(() => setFeedback(null), 3000);
  }, []);

  useEffect(() => () => { if (feedbackTimer.current) clearTimeout(feedbackTimer.current); }, []);

  const available = useMemo(() => rewardPool.filter((r) => r.status === 'available'), [rewardPool]);
  const redeemed = useMemo(() => rewardPool.filter((r) => r.status === 'redeemed'), [rewardPool]);
  const maxZ = useMemo(() => Math.max(1, ...available.map((r) => r.zIndex || 1)), [available]);

  const visibleAvailable = useMemo(
    () => available.filter((item) => filter === 'all' || item.verb === filter),
    [available, filter]
  );

  const counts = useMemo(() => {
    const map: Record<RewardVerb, number> = { eat: 0, drink: 0, buy: 0, watch: 0, play: 0, rest: 0, other: 0 };
    available.forEach((item) => { map[item.verb] += 1; });
    return map;
  }, [available]);

  // Build a map: sticker.id → season category color.
  // Resolves the season for the sticker's source entity (dispatch on
  // sourceType + sourceId), then looks up the category color.
  const seasonColorMap = useMemo(() => {
    const colorForSeasonId = (seasonId: string | undefined): string | undefined => {
      if (!seasonId) return undefined;
      const season = activeSeasons.find((s) => s.id === seasonId);
      if (!season) return undefined;
      const cat = categories.find((c) => c.id === season.category || c.name === season.category);
      return cat?.color;
    };

    const seasonIdForSticker = (sticker: typeof available[number]): string | undefined => {
      const sourceId = sticker.sourceId;
      if (!sourceId) return undefined;

      switch (sticker.sourceType) {
        case 'season':
          return sourceId;
        case 'chapter': {
          // Legacy chapter stickers — chapters were removed in Phase 5b. Cannot resolve back to a season.
          return undefined;
        }
        case 'quest': {
          const quest = mainQuests.find((q) => q.id === sourceId);
          return quest?.seasonId;
        }
        case 'task': {
          const task = customTasks.find((t) => t.id === sourceId);
          if (!task) return undefined;
          if (task.linkedSeasonId || task.seasonId) return task.linkedSeasonId || task.seasonId;
          if (task.linkedMainQuestId) {
            const quest = mainQuests.find((q) => q.id === task.linkedMainQuestId);
            return quest?.seasonId;
          }
          return undefined;
        }
        default:
          return undefined;
      }
    };

    const result: Record<string, string> = {};
    for (const sticker of available) {
      const color = colorForSeasonId(seasonIdForSticker(sticker));
      if (color) result[sticker.id] = color;
    }
    return result;
  }, [available, customTasks, mainQuests, activeSeasons, categories]);

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);

  const redeemSingle = useCallback((id: string) => {
    const result = redeemRewardSticker(id);
    if (result.success) {
      setSelectedIds((prev) => prev.filter((x) => x !== id));
      const sticker = rewardPool.find((r) => r.id === id);
      showFeedback('success', t('rewards.command_success').replace('{item}', sticker?.object || ''));
    } else {
      showFeedback('error', t('rewards.error_redeem_failed'));
    }
  }, [redeemRewardSticker, rewardPool, showFeedback, t]);

  const unredeemSingle = useCallback((id: string) => {
    const sticker = rewardPool.find((r) => r.id === id);
    const result = restoreRewardSticker(id);
    if (result.success) {
      showFeedback('success', t('rewards.unredeem_success').replace('{item}', sticker?.object || sticker?.rawText || ''));
    } else {
      showFeedback('error', t('rewards.error_unredeem_failed'));
    }
  }, [restoreRewardSticker, rewardPool, showFeedback, t]);

  const redeemSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    let successCount = 0;
    let failureCount = 0;
    for (const id of selectedIds) {
      const result = redeemRewardSticker(id);
      if (result.success) {
        successCount++;
      } else {
        failureCount++;
      }
    }
    if (successCount > 0) {
      setSelectedIds((prev) => prev.filter((x) => !selectedIds.includes(x)));
      showFeedback('success', t('rewards.log_redeemed_count').replace('{count}', String(successCount)));
    } else if (failureCount > 0) {
      showFeedback('error', t('rewards.error_redeem_failed'));
    }
  }, [selectedIds, redeemRewardSticker, showFeedback, t]);

  const deleteSelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    selectedIds.forEach((id) => deleteRewardSticker(id));
    if (editingSticker && selectedIds.includes(editingSticker.id)) {
      setEditingSticker(null);
    }
    setSelectedIds([]);
  }, [selectedIds, deleteRewardSticker, editingSticker]);

  const handleShuffle = useCallback(() => {
    if (available.length === 0) return;
    randomizeRewardBoardLayout();
  }, [available.length, randomizeRewardBoardLayout]);

  const handleSaveEdit = useCallback((id: string, updates: {
    rawText: string;
    verb: RewardVerb;
    object: string;
    quantity?: number;
    unit?: string;
    emoji?: string;
  }) => {
    updateRewardStickerData(id, updates);
  }, [updateRewardStickerData]);

  return (
    <PageContainer>
      <Header>
        <Title>🎁 {t('rewards.title')}</Title>
        <Subtitle>{t('rewards.subtitle')}</Subtitle>
      </Header>

      <RewardToolbar
        filter={filter}
        onFilterChange={setFilter}
        onShuffle={handleShuffle}
        onRedeemSelected={redeemSelected}
        onDeleteSelected={deleteSelected}
        selectedCount={selectedIds.length}
        hasAvailable={available.length > 0}
      />

      <RewardVerbChips counts={counts} />

      {feedback && <FeedbackBanner $type={feedback.type}>{feedback.message}</FeedbackBanner>}

      <Hint>{t('rewards.selected_count').replace('{count}', selectedIds.length.toString())}</Hint>

      <RewardBoard
        stickers={visibleAvailable}
        selectedIds={selectedIds}
        seasonColorMap={seasonColorMap}
        onSelect={toggleSelect}
        onRedeem={redeemSingle}
        onEdit={setEditingSticker}
        onUpdatePosition={updateRewardStickerPosition}
        maxZ={maxZ}
      />

      <RedeemedHistory redeemed={redeemed} onUnredeem={unredeemSingle} />

      <RewardEditModal
        sticker={editingSticker}
        onClose={() => setEditingSticker(null)}
        onSave={handleSaveEdit}
      />
    </PageContainer>
  );
}

export default RewardBoardPage;
