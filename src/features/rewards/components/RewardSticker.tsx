import styled, { useTheme } from 'styled-components';
import type { RewardSticker as RewardStickerType } from '../../../types/task';
import type { Theme } from '../../../styles/theme';
import { VERB_DEFAULT_EMOJI } from '../lib/reward-emoji-map';

const Card = styled.button<{
  $selected: boolean;
  $x: number;
  $y: number;
  $rotation: number;
  $z: number;
  $borderColor: string;
  $bgColor: string;
}>`
  position: absolute;
  width: 170px;
  min-height: 90px;
  left: ${({ $x }) => $x}px;
  top: ${({ $y }) => $y}px;
  z-index: ${({ $z }) => $z};
  border: 2px solid ${({ $borderColor }) => $borderColor};
  border-radius: 12px;
  background: ${({ $bgColor }) => $bgColor};
  color: ${({ theme }) => theme.colors.text.primary};
  text-align: left;
  padding: 12px;
  cursor: grab;
  user-select: none;
  touch-action: none;
  transform: rotate(${({ $rotation }) => $rotation}deg);
  box-shadow: ${({ $selected, theme }) =>
    $selected
      ? `0 0 0 2px ${theme.colors.accent.purple}, ${theme.colors.reward.selectedGlow}`
      : theme.colors.reward.shadow};
  transition: box-shadow 0.15s ease;
`;

const TopRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
`;

const Emoji = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.lg};
  line-height: 1;
`;

const QuantityBadge = styled.span<{ $borderColor: string }>`
  background: ${({ $borderColor }) => $borderColor}33;
  color: ${({ $borderColor }) => $borderColor};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: 700;
  padding: 2px 6px;
  border-radius: 99px;
`;

const ObjectName = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: 700;
  margin: 6px 0 4px;
  line-height: 1.2;
`;

interface RewardStickerProps {
  sticker: RewardStickerType;
  selected: boolean;
  seasonColor?: string;
  /** Number of identical stickers stacked under this card. Defaults to 1. */
  stackCount?: number;
  onClick: () => void;
  onDoubleClick: () => void;
  onContextMenu: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => void;
}

export function RewardStickerCard({
  sticker,
  selected,
  seasonColor,
  stackCount = 1,
  onClick,
  onDoubleClick,
  onContextMenu,
  onPointerDown,
}: RewardStickerProps) {
  const theme = useTheme() as Theme;
  const borderColor = seasonColor || theme.colors.border.secondary;
  const emoji = sticker.emoji || VERB_DEFAULT_EMOJI[sticker.verb] || '📦';
  const bgColor = seasonColor
    ? `linear-gradient(135deg, ${seasonColor}22 0%, ${seasonColor}11 100%)`
    : theme.colors.reward.cardBg;

  return (
    <Card
      $selected={selected}
      $x={sticker.x}
      $y={sticker.y}
      $rotation={sticker.rotation}
      $z={sticker.zIndex || 1}
      $borderColor={borderColor}
      $bgColor={bgColor}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onContextMenu={onContextMenu}
      onPointerDown={onPointerDown}
      title={sticker.rawText}
    >
      <TopRow>
        <Emoji>{emoji}</Emoji>
        {(() => {
          // Combine the sticker's own quantity (e.g. "drink 2 coffees") with
          // the stack count (3 identical stickers on the board) into one badge.
          const effective = (sticker.quantity || 1) * stackCount;
          if (effective <= 1) return null;
          return (
            <QuantityBadge $borderColor={borderColor}>
              x{effective}{sticker.unit || ''}
            </QuantityBadge>
          );
        })()}
      </TopRow>
      <ObjectName>{sticker.object}</ObjectName>
    </Card>
  );
}
