import { useEffect, useRef, useCallback } from 'react';
import styled from 'styled-components';
import type { RewardSticker } from '../../../types/task';
import { useTranslation } from '../../../lib/i18n/useTranslation';
import { RewardStickerCard } from './RewardSticker';

const BoardContainer = styled.div`
  position: relative;
  height: 520px;
  border: 1px solid ${({ theme }) => theme.colors.border.secondary};
  border-radius: 14px;
  background: ${({ theme }) => theme.colors.bg.secondary};
  overflow: hidden;
  margin-bottom: 16px;
`;

const EmptyHint = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.tertiary};
  padding: 12px;
`;

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

interface RewardBoardProps {
  stickers: RewardSticker[];
  selectedIds: string[];
  seasonColorMap: Record<string, string>;
  onSelect: (id: string) => void;
  onRedeem: (id: string) => void;
  onEdit: (sticker: RewardSticker) => void;
  onUpdatePosition: (id: string, x: number, y: number, zIndex: number) => void;
  maxZ: number;
}

export function RewardBoard({
  stickers,
  selectedIds,
  seasonColorMap,
  onSelect,
  onRedeem,
  onEdit,
  onUpdatePosition,
  maxZ,
}: RewardBoardProps) {
  const { t } = useTranslation();
  const boardRef = useRef<HTMLDivElement | null>(null);
  const dragState = useRef<{
    id: string;
    offsetX: number;
    offsetY: number;
    zIndex: number;
    startClientX: number;
    startClientY: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const onStickerPointerDown = (e: React.PointerEvent<HTMLButtonElement>, sticker: RewardSticker) => {
    if (e.button !== 0) return;
    if (!boardRef.current) return;
    e.preventDefault();
    const rect = boardRef.current.getBoundingClientRect();
    dragState.current = {
      id: sticker.id,
      offsetX: e.clientX - rect.left - sticker.x,
      offsetY: e.clientY - rect.top - sticker.y,
      zIndex: maxZ + 1,
      startClientX: e.clientX,
      startClientY: e.clientY,
      moved: false,
    };
  };

  const clickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const onStickerClick = useCallback((id: string) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (clickTimerRef.current) clearTimeout(clickTimerRef.current);
    clickTimerRef.current = setTimeout(() => {
      onSelect(id);
      clickTimerRef.current = null;
    }, 200);
  }, [onSelect]);

  const onStickerDoubleClick = useCallback((id: string) => {
    if (clickTimerRef.current) {
      clearTimeout(clickTimerRef.current);
      clickTimerRef.current = null;
    }
    suppressClickRef.current = false;
    onRedeem(id);
  }, [onRedeem]);

  const onStickerContextMenu = (e: React.MouseEvent<HTMLButtonElement>, sticker: RewardSticker) => {
    e.preventDefault();
    onEdit(sticker);
  };

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (!boardRef.current || !dragState.current) return;
      const dx = e.clientX - dragState.current.startClientX;
      const dy = e.clientY - dragState.current.startClientY;
      const distance = Math.hypot(dx, dy);
      if (distance < 4) return;
      dragState.current.moved = true;
      const rect = boardRef.current.getBoundingClientRect();
      const x = clamp(e.clientX - rect.left - dragState.current.offsetX, 0, rect.width - 170);
      const y = clamp(e.clientY - rect.top - dragState.current.offsetY, 0, rect.height - 90);
      suppressClickRef.current = true;
      onUpdatePosition(dragState.current.id, x, y, dragState.current.zIndex);
    };

    const handlePointerUp = () => {
      if (dragState.current?.moved) {
        suppressClickRef.current = true;
      }
      dragState.current = null;
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [onUpdatePosition]);

  // Group identical stickers (same verb+object+unit+sourceType) into one card
  // with a stack count badge. The "head" sticker (oldest by createdAt) carries
  // the position and id for click/drag/redeem; redeeming peels off one at a time.
  const groups = (() => {
    const map = new Map<string, RewardSticker[]>();
    for (const s of stickers) {
      const key = `${s.sourceType}|${s.verb}|${s.object}|${s.unit || ''}|${s.quantity ?? ''}`;
      const arr = map.get(key);
      if (arr) arr.push(s);
      else map.set(key, [s]);
    }
    return Array.from(map.values()).map((arr) => {
      const sorted = [...arr].sort((a, b) =>
        (a.createdAt || '').localeCompare(b.createdAt || '')
      );
      return { head: sorted[0], count: sorted.length };
    });
  })();

  return (
    <BoardContainer ref={boardRef}>
      {groups.length === 0 ? (
        <EmptyHint>{t('rewards.empty_available')}</EmptyHint>
      ) : (
        groups.map(({ head, count }) => (
          <RewardStickerCard
            key={head.id}
            sticker={head}
            stackCount={count}
            selected={selectedIds.includes(head.id)}
            seasonColor={seasonColorMap[head.id]}
            onClick={() => onStickerClick(head.id)}
            onDoubleClick={() => onStickerDoubleClick(head.id)}
            onContextMenu={(e) => onStickerContextMenu(e, head)}
            onPointerDown={(e) => onStickerPointerDown(e, head)}
          />
        ))
      )}
    </BoardContainer>
  );
}
