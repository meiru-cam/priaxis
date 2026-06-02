/**
 * BackfillBanner — non-blocking notice for `quests.backfilled` events.
 *
 * PR A emits a `quests.backfilled` event after first-load skill classification
 * with `details: { count, attempted }`. SeasonPage subscribes to the event log
 * and renders this banner above the toolbar to surface what happened.
 *
 * Auto-dismisses after 6s; users can also click ✕ to dismiss immediately.
 */

import { useEffect } from 'react';
import styled from 'styled-components';

const Banner = styled.div`
  background: ${({ theme }) => theme.colors.accent.green}1a;
  border: 1px solid ${({ theme }) => theme.colors.accent.green}55;
  color: ${({ theme }) => theme.colors.text.primary};
  padding: 8px 14px;
  border-radius: 8px;
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: ${({ theme }) => theme.typography.weights.medium};
  line-height: 1.3;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
`;

const Close = styled.button`
  background: transparent;
  border: none;
  cursor: pointer;
  color: inherit;
  font-size: ${({ theme }) => theme.typography.sizes.base};
  padding: 0 4px;
  line-height: 1;
`;

interface Props {
  count: number;
  attempted?: number;
  onDismiss: () => void;
}

export function BackfillBanner({ count, attempted, onDismiss }: Props) {
  // Auto-dismiss after 6s
  useEffect(() => {
    const t = setTimeout(onDismiss, 6000);
    return () => clearTimeout(t);
  }, [onDismiss]);

  return (
    <Banner role="status">
      <span>
        {attempted && attempted > count
          ? `${count} of ${attempted} quests classified into your skill registry`
          : `${count} quests classified into your skill registry`}
      </span>
      <Close type="button" onClick={onDismiss} aria-label="Dismiss">✕</Close>
    </Banner>
  );
}
