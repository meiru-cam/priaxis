import { useState } from 'react';
import styled, { useTheme } from 'styled-components';
import EmojiPicker, { Theme as EmojiPickerTheme } from 'emoji-picker-react';
import type { EmojiClickData } from 'emoji-picker-react';
import type { Season, MainQuest } from '../../../types/task';
import { useTranslation, type TranslationKey } from '../../../lib/i18n/useTranslation';
import { getSeasonEmoji } from '../../../lib/season-emoji';
import { getSeasonProgress } from '../../../lib/season-progress';
import { getDeadlineState, type DeadlineState } from '../../../lib/season-deadline';
import { Modal } from '../../../components/ui/Modal';

interface SeasonCardProps {
  season: Season;
  quests: MainQuest[];
  categoryColor: string;
  categoryLabel: string;
  /** Override "today" for deterministic tests; defaults to new Date(). */
  today?: Date;
  onOpenQuest: (quest: MainQuest) => void;
  onAddQuest: (seasonId: string) => void;
  onEditSeason: (season: Season) => void;
  onCompleteSeason: (season: Season) => void;
  onDeleteSeason: (season: Season) => void;
  onChangeEmoji: (season: Season, emoji: string) => void;
}

const Card = styled.div<{ $color: string }>`
  position: relative;
  background: ${({ theme }) => theme.colors.bg.card};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: 9px;
  padding: 10px 12px 0 14px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  cursor: pointer;
  transition: border-color 0.15s ease;

  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    bottom: 0;
    width: 3px;
    background: ${({ $color }) => $color};
    box-shadow: 0 0 8px ${({ $color }) => $color};
  }

  &:hover {
    border-color: ${({ theme }) => theme.colors.accent.purple};
  }
`;

const Top = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 8px;
`;

const IdBlock = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
`;

const Crest = styled.button`
  appearance: none;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: ${({ theme }) => theme.typography.sizes.base};
  background: ${({ theme }) => theme.colors.bg.tertiary};
  border: 1px solid ${({ theme }) => theme.colors.border.secondary};
  flex-shrink: 0;
  cursor: pointer;
  font-family: inherit;
  padding: 0;
  transition: border-color 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.accent.purple};
  }
`;

const PickerFooter = styled.div`
  display: flex;
  justify-content: flex-end;
  padding: 10px 4px 0;
`;

const ResetButton = styled.button`
  appearance: none;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.border.secondary};
  color: ${({ theme }) => theme.colors.text.secondary};
  border-radius: 6px;
  padding: 6px 12px;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  cursor: pointer;
  font-family: inherit;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.accent.purple};
    color: ${({ theme }) => theme.colors.accent.purple};
  }
`;

const NameBlock = styled.div`
  min-width: 0;
  flex: 1;
`;

const Title = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: 600;
  line-height: 1.2;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: ${({ theme }) => theme.colors.text.primary};
`;

const Motivation = styled.button<{ $empty: boolean }>`
  appearance: none;
  background: transparent;
  border: none;
  padding: 0;
  margin-top: 2px;
  font: inherit;
  text-align: left;
  width: 100%;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  line-height: 1.3;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
  color: ${({ theme, $empty }) => ($empty ? theme.colors.text.tertiary : theme.colors.text.secondary)};
  font-style: ${({ $empty }) => ($empty ? 'normal' : 'italic')};
`;

const RightCluster = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
`;

const ActionRow = styled.div`
  display: flex;
  flex-direction: row;
  gap: 2px;
`;

const IconBtn = styled.button<{ $variant?: 'success' | 'neutral' }>`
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

  & svg {
    width: 16px;
    height: 16px;
  }

  &:hover {
    border-color: ${({ theme, $variant }) =>
      $variant === 'success' ? `${theme.colors.semantic.success}88` : theme.colors.border.secondary};
    color: ${({ theme, $variant }) =>
      $variant === 'success' ? theme.colors.semantic.success : theme.colors.text.primary};
    background: ${({ theme }) => theme.colors.bg.tertiary};
  }
`;

const Ring = styled.svg`
  width: 38px;
  height: 38px;
  flex-shrink: 0;
`;

const MetaRow = styled.div`
  display: flex;
  gap: 6px;
  margin-top: 5px;
  flex-wrap: wrap;
`;

const ValueTag = styled.span<{ $color: string }>`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-weight: 700;
  color: ${({ $color }) => $color};
  text-transform: uppercase;
  letter-spacing: 0.4px;
`;

const Pill = styled.span<{ $variant?: 'default' | 'urgent' }>`
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: 9px;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.3px;
  ${({ $variant, theme }) =>
    $variant === 'urgent'
      ? `background: ${theme.colors.semantic.danger}22; color: ${theme.colors.semantic.danger}; border: 1px solid ${theme.colors.semantic.danger}66;`
      : `background: ${theme.colors.bg.tertiary}; color: ${theme.colors.text.secondary}; border: 1px solid ${theme.colors.border.secondary};`}
`;

const QuestRowBadges = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 7px;
  min-height: 22px;
`;

const QuestBadge = styled.button<{ $dotColor: string; $done: boolean }>`
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  background: ${({ theme, $done }) => ($done ? theme.colors.card.green.bg : theme.colors.bg.tertiary)};
  border: 1px solid ${({ theme, $done }) => ($done ? theme.colors.semantic.success : theme.colors.border.primary)};
  border-radius: 10px;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.primary};
  cursor: pointer;
  font-family: inherit;
  max-width: 100%;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: all 0.15s ease;

  &::before {
    content: ${({ $done }) => ($done ? "'✓'" : "''")};
    width: ${({ $done }) => ($done ? 'auto' : '5px')};
    height: ${({ $done }) => ($done ? 'auto' : '5px')};
    border-radius: 50%;
    flex-shrink: 0;
    background: ${({ $dotColor, $done }) => ($done ? 'transparent' : $dotColor)};
    color: ${({ theme }) => theme.colors.semantic.success};
    font-size: 10px;
    font-weight: 700;
    line-height: 1;
  }

  &:hover {
    border-color: ${({ theme, $done }) => ($done ? theme.colors.semantic.success : theme.colors.accent.purple)};
    color: ${({ theme, $done }) => ($done ? theme.colors.text.primary : theme.colors.accent.purple)};
  }
`;

const MoreBadge = styled.button`
  appearance: none;
  padding: 2px 7px;
  background: transparent;
  border: 1px dashed ${({ theme }) => theme.colors.border.primary};
  border-radius: 10px;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
  cursor: pointer;
  font-family: inherit;
`;

const AddQuestBadge = styled.button`
  appearance: none;
  padding: 2px 8px;
  background: transparent;
  border: 1px dashed ${({ theme }) => theme.colors.accent.purple};
  border-radius: 10px;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.accent.purple};
  cursor: pointer;
  font-family: inherit;
  transition: background 0.15s ease;
  &:hover { background: ${({ theme }) => theme.colors.card.purple.bg}; }
`;

const EmptyCta = styled.button`
  width: 100%;
  margin-top: 7px;
  padding: 6px;
  background: transparent;
  border: 1px dashed ${({ theme }) => theme.colors.border.primary};
  border-radius: 8px;
  color: ${({ theme }) => theme.colors.text.tertiary};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-weight: 500;
  cursor: pointer;
  font-family: inherit;
  transition: all 0.15s ease;

  &:hover {
    border-style: solid;
    border-color: ${({ theme }) => theme.colors.accent.purple};
    color: ${({ theme }) => theme.colors.accent.purple};
  }
`;

const RewardStrip = styled.button<{ $empty: boolean }>`
  appearance: none;
  margin: 8px -12px 0 -14px;
  margin-top: auto;
  padding: 7px 12px 7px 14px;
  background: ${({ theme, $empty }) => ($empty ? 'transparent' : theme.colors.bg.tertiary)};
  border: none;
  border-top: 1px solid ${({ theme }) => theme.colors.border.secondary};
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  cursor: pointer;
  font-family: inherit;
  text-align: left;
`;

const RewardSlot = styled.span<{ $empty: boolean; $gold?: boolean }>`
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  flex: 1;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme, $empty, $gold }) =>
    $empty ? theme.colors.text.tertiary : $gold ? theme.colors.accent.gold : theme.colors.text.primary};
  font-style: ${({ $empty }) => ($empty ? 'italic' : 'normal')};
  font-weight: ${({ $gold }) => ($gold ? 600 : 400)};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

function getQuestDotColor(theme: ReturnType<typeof useTheme>, quest: MainQuest, today: Date): string {
  if (quest.deadline) {
    const due = new Date(quest.deadline);
    if (due < today && quest.status !== 'completed') return theme.colors.semantic.danger;
  }
  if (quest.status !== 'active') return theme.colors.text.tertiary;
  if (quest.progress >= 100) return theme.colors.semantic.info;
  if (quest.progress > 0) return theme.colors.semantic.success;
  return theme.colors.text.tertiary;
}

function statusRank(quest: MainQuest): number {
  if (quest.status === 'active' && quest.progress > 0) return 0;
  if (quest.status === 'active') return 1;
  if (quest.status === 'locked') return 2;
  return 3; // completed / archived
}

const COLLAPSED_QUEST_COUNT = 3;

function sortQuests(quests: MainQuest[]): MainQuest[] {
  return [...quests].sort((a, b) => {
    const ar = statusRank(a);
    const br = statusRank(b);
    if (ar !== br) return ar - br;
    if (a.deadline && b.deadline) return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
    if (a.deadline) return -1;
    if (b.deadline) return 1;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

function formatDeadlinePill(
  state: DeadlineState,
  t: (key: TranslationKey, params?: Record<string, string | number>) => string,
): string {
  if (state.kind === 'none') return '';
  // Parse 'YYYY-MM-DD' as a local calendar day so toLocaleDateString doesn't
  // shift the date forward/back across the UTC-midnight boundary.
  const [y, m, d] = state.endDate.split('-').map(Number);
  const dateStr = new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  if (state.kind === 'overdue') return `⏰ ${dateStr} · ${t('season.card.deadline_overdue')}`;
  return `⏰ ${dateStr} · ${t('season.card.deadline_days_remaining', { n: state.daysRemaining })}`;
}

function stop(handler: () => void) {
  return (e: React.MouseEvent) => {
    e.stopPropagation();
    handler();
  };
}

/** Cheap luminance check on a hex or rgb/rgba color string. */
function isDarkColor(color: string): boolean {
  const rgbMatch = color.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbMatch) {
    return Number(rgbMatch[1]) + Number(rgbMatch[2]) + Number(rgbMatch[3]) < 384;
  }
  const hexMatch = color.match(/^#([0-9a-f]{6})$/i);
  if (hexMatch) {
    const hex = hexMatch[1];
    return parseInt(hex.slice(0, 2), 16) + parseInt(hex.slice(2, 4), 16) + parseInt(hex.slice(4, 6), 16) < 384;
  }
  // Unknown format (gradient, named color) — fall back to dark.
  return true;
}

export function SeasonCard({
  season,
  quests,
  categoryColor,
  categoryLabel,
  today = new Date(),
  onOpenQuest,
  onAddQuest,
  onEditSeason,
  onCompleteSeason,
  onDeleteSeason,
  onChangeEmoji,
}: SeasonCardProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [questsExpanded, setQuestsExpanded] = useState(false);
  const seasonQuests = quests.filter((q) => q.seasonId === season.id && q.status !== 'archived');
  const questCount = seasonQuests.length;
  const progress = getSeasonProgress(season, quests);
  const deadlineState = getDeadlineState(season.endDate, today);
  const deadlinePill = formatDeadlinePill(deadlineState, t);
  const sortedQuests = sortQuests(seasonQuests);
  const visible = questsExpanded ? sortedQuests : sortedQuests.slice(0, COLLAPSED_QUEST_COUNT);
  const overflow = questsExpanded ? 0 : Math.max(0, sortedQuests.length - COLLAPSED_QUEST_COUNT);
  const canCollapse = questsExpanded && sortedQuests.length > COLLAPSED_QUEST_COUNT;
  const extraValuesCount = Math.max(0, season.values.length - 1);
  const ringCircumference = 2 * Math.PI * 15;
  const ringDash = (progress / 100) * ringCircumference;

  const handleEditSeasonRaw = () => onEditSeason(season);
  const handleAddQuest = stop(() => onAddQuest(season.id));
  const handleEditSeason = stop(handleEditSeasonRaw);
  const handleCompleteSeason = stop(() => onCompleteSeason(season));
  const handleDeleteSeason = stop(() => onDeleteSeason(season));
  const handleToggleQuests = stop(() => setQuestsExpanded((prev) => !prev));
  const handleOpenEmojiPicker = stop(() => setPickerOpen(true));
  const handlePickEmoji = (data: EmojiClickData) => {
    onChangeEmoji(season, data.emoji);
    setPickerOpen(false);
  };
  const handleResetEmoji = () => {
    if (season.emoji) onChangeEmoji(season, '');
    setPickerOpen(false);
  };

  return (
    <>
    <Card
      $color={categoryColor}
      data-testid="season-card-body"
      role="button"
      tabIndex={0}
      aria-label={`Edit ${season.name}`}
      onClick={handleEditSeasonRaw}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleEditSeasonRaw();
        }
      }}
    >
      <Top>
        <IdBlock>
          <Crest
            type="button"
            onClick={handleOpenEmojiPicker}
            aria-label={t('season.action.change_emoji')}
            title={t('season.action.change_emoji')}
          >
            {getSeasonEmoji(season)}
          </Crest>
          <NameBlock>
            <Title title={season.name}>{season.name}</Title>
            <Motivation $empty={!season.motivation} type="button" onClick={handleEditSeason}>
              {season.motivation ? (
                <>
                  <span>“</span>
                  {season.motivation}
                  <span>”</span>
                </>
              ) : (
                t('season.card.empty_motivation_cta')
              )}
            </Motivation>
          </NameBlock>
        </IdBlock>
        <RightCluster>
          <ActionRow>
            <IconBtn
              type="button"
              $variant="success"
              onClick={handleCompleteSeason}
              aria-label={t('season.action.complete')}
              title={t('season.action.complete')}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                <polyline points="22 4 12 14.01 9 11.01" />
              </svg>
            </IconBtn>
            <IconBtn
              type="button"
              onClick={handleDeleteSeason}
              aria-label={t('season.action.delete')}
              title={t('season.action.delete')}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                <line x1="10" y1="11" x2="10" y2="17" />
                <line x1="14" y1="11" x2="14" y2="17" />
              </svg>
            </IconBtn>
          </ActionRow>
          <Ring viewBox="0 0 36 36" aria-label={`${progress}%`}>
          <circle cx="18" cy="18" r="15" fill="none" stroke={theme.colors.border.secondary} strokeWidth="3" />
          <circle
            cx="18" cy="18" r="15" fill="none"
            stroke={categoryColor} strokeWidth="3"
            strokeDasharray={`${ringDash} ${ringCircumference}`}
            transform="rotate(-90 18 18)"
            strokeLinecap="round"
          />
            <text x="18" y="22" textAnchor="middle" fill={theme.colors.text.primary} fontSize="9.5" fontWeight="700">
              {progress}%
            </text>
          </Ring>
        </RightCluster>
      </Top>

      <MetaRow>
        <ValueTag $color={categoryColor}>{categoryLabel}</ValueTag>
        {extraValuesCount > 0 && (
          <Pill>{t('season.card.value_more', { n: extraValuesCount })}</Pill>
        )}
        {deadlinePill && (
          <Pill $variant={deadlineState.kind === 'urgent' || deadlineState.kind === 'overdue' ? 'urgent' : 'default'}>
            {deadlinePill}
          </Pill>
        )}
        {questCount > 0 && <Pill>⚔️ {questCount}</Pill>}
      </MetaRow>

      {questCount === 0 ? (
        <EmptyCta type="button" onClick={handleAddQuest}>
          {t('season.card.empty_quests_cta')}
        </EmptyCta>
      ) : (
        <QuestRowBadges>
          {visible.map((quest) => (
            <QuestBadge
              key={quest.id}
              type="button"
              $dotColor={getQuestDotColor(theme, quest, today)}
              $done={quest.status === 'completed'}
              data-completed={quest.status === 'completed'}
              onClick={stop(() => onOpenQuest(quest))}
              title={quest.title}
            >
              {quest.title}
            </QuestBadge>
          ))}
          {overflow > 0 && (
            <MoreBadge type="button" onClick={handleToggleQuests} aria-expanded={false}>
              +{overflow} more
            </MoreBadge>
          )}
          {canCollapse && (
            <MoreBadge type="button" onClick={handleToggleQuests} aria-expanded={true}>
              {t('season.card.show_less')}
            </MoreBadge>
          )}
          <AddQuestBadge type="button" onClick={handleAddQuest} title={t('season.card.empty_quests_cta')}>
            + Add quest
          </AddQuestBadge>
        </QuestRowBadges>
      )}

      <RewardStrip
        $empty={!season.reward && !season.rewardTitle}
        type="button"
        onClick={handleEditSeason}
      >
        <RewardSlot $empty={!season.reward}>
          <span>🎁</span>
          <span>{season.reward || t('season.card.empty_reward_cta')}</span>
        </RewardSlot>
        <RewardSlot $empty={!season.rewardTitle} $gold>
          <span>🏆</span>
          <span>{season.rewardTitle ? `"${season.rewardTitle}"` : t('season.card.empty_title_cta')}</span>
        </RewardSlot>
      </RewardStrip>
    </Card>
    <Modal
      isOpen={pickerOpen}
      onClose={() => setPickerOpen(false)}
      title={t('season.action.change_emoji')}
      size="sm"
    >
      <EmojiPicker
        onEmojiClick={handlePickEmoji}
        autoFocusSearch={false}
        theme={isDarkColor(theme.colors.bg.card) ? EmojiPickerTheme.DARK : EmojiPickerTheme.LIGHT}
        width="100%"
        height={380}
        previewConfig={{ showPreview: false }}
        lazyLoadEmojis={false}
      />
      <PickerFooter>
        <ResetButton type="button" onClick={handleResetEmoji}>
          {t('season.action.reset_emoji')}
        </ResetButton>
      </PickerFooter>
    </Modal>
    </>
  );
}
