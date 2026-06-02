import { useMemo, useState } from 'react';
import styled from 'styled-components';
import { useGameStore } from '../../../stores';
import { selectRewardPool } from '../../../stores/selectors';
import type { RewardSticker } from '../../../types/task';
import { useTranslation } from '../../../lib/i18n/useTranslation';

const PANEL_LIMIT = 3;

const Panel = styled.div`
  background: ${({ theme }) => theme.colors.bg.card};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: 12px;
  padding: 16px 18px;
  margin-bottom: 18px;
`;

const PanelTitle = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 12px;
`;

const TitleText = styled.h3`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.sizes.base};
  font-weight: 600;
  color: ${({ theme }) => theme.colors.text.primary};
`;

const Meta = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

const RewardRow = styled.button`
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 10px 0;
  border: none;
  background: transparent;
  text-align: left;
  border-top: 1px dashed ${({ theme }) => theme.colors.border.secondary};
  cursor: pointer;
  transition: opacity 0.2s ease;

  &:first-of-type {
    border-top: none;
    padding-top: 4px;
  }

  &:hover {
    opacity: 0.85;
  }
`;

const Icon = styled.div`
  width: 36px;
  height: 36px;
  border-radius: 8px;
  background: rgba(181, 137, 0, 0.15);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: ${({ theme }) => theme.typography.sizes.base};
  flex-shrink: 0;
`;

const NameBlock = styled.div`
  flex: 1;
  min-width: 0;
`;

const Name = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: 500;
  color: ${({ theme }) => theme.colors.text.primary};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const Source = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
  margin-top: 2px;
`;

const RedeemHint = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-weight: 600;
  color: ${({ theme }) => theme.colors.accent.gold};
`;

const Count = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-weight: 600;
  color: ${({ theme }) => theme.colors.text.secondary};
  margin-left: 6px;
`;

const Footer = styled.button`
  width: 100%;
  margin-top: 8px;
  padding: 8px 0;
  border: none;
  background: transparent;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.accent.purple};
  cursor: pointer;

  &:hover {
    text-decoration: underline;
  }
`;

const Empty = styled.div`
  text-align: center;
  padding: 16px 0;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

const VERB_EMOJI: Record<string, string> = {
  eat: '🍜',
  drink: '☕',
  buy: '🛍️',
  watch: '🎬',
  play: '🎮',
  rest: '🌳',
  other: '🎁',
};

function rewardLabel(r: RewardSticker): string {
  const parts = [
    r.verb && capitalize(r.verb),
    r.quantity ? `${r.quantity}${r.unit ? ` ${r.unit}` : ''}` : null,
    r.object,
  ].filter(Boolean);
  return parts.join(' ') || r.rawText || 'Reward';
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function RewardsListPanel() {
  const { t } = useTranslation();
  const rewardPool = useGameStore(selectRewardPool);
  const redeemRewardSticker = useGameStore((s) => s.redeemRewardSticker);
  const [showAll, setShowAll] = useState(false);

  const available = useMemo(
    () => rewardPool.filter((r) => r.status === 'available'),
    [rewardPool]
  );

  const groups = useMemo(() => {
    const map = new Map<string, { label: string; emoji: string; rewards: RewardSticker[] }>();
    for (const r of available) {
      const emoji = r.emoji || VERB_EMOJI[r.verb] || '🎁';
      const label = rewardLabel(r);
      const key = `${emoji}|${label}`;
      const entry = map.get(key);
      if (entry) entry.rewards.push(r);
      else map.set(key, { label, emoji, rewards: [r] });
    }
    return Array.from(map.values());
  }, [available]);

  const visible = showAll ? groups : groups.slice(0, PANEL_LIMIT);

  return (
    <Panel>
      <PanelTitle>
        <TitleText>{t('daily.panel.rewards_title')}</TitleText>
        <Meta>{available.length} available</Meta>
      </PanelTitle>
      {visible.length === 0 && (
        <Empty>No rewards yet. Complete tasks with rewards attached.</Empty>
      )}
      {visible.map((group) => {
        const first = group.rewards[0];
        const count = group.rewards.length;
        return (
          <RewardRow
            key={`${group.emoji}|${group.label}`}
            onClick={() => redeemRewardSticker(first.id)}
            title="Click to redeem one"
          >
            <Icon>{group.emoji}</Icon>
            <NameBlock>
              <Name>
                {group.label}
                {count > 1 && <Count>×{count}</Count>}
              </Name>
              {count === 1 && first.sourceTaskName && (
                <Source>From: {first.sourceTaskName}</Source>
              )}
            </NameBlock>
            <RedeemHint>Redeem →</RedeemHint>
          </RewardRow>
        );
      })}
      {groups.length > PANEL_LIMIT && (
        <Footer onClick={() => setShowAll((v) => !v)}>
          {showAll ? 'Show less ↑' : `View all ${available.length} rewards →`}
        </Footer>
      )}
    </Panel>
  );
}

export default RewardsListPanel;
