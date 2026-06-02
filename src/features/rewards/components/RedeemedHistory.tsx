import { useMemo, useState } from 'react';
import styled from 'styled-components';
import type { RewardSticker } from '../../../types/task';
import { useTranslation } from '../../../lib/i18n/useTranslation';

const Section = styled.div`
  margin-top: 16px;
`;

const SectionHeader = styled.button`
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  background: none;
  border: none;
  padding: 8px 0;
  cursor: pointer;
  color: ${({ theme }) => theme.colors.text.primary};
`;

const SectionTitle = styled.h3`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.sizes.base};
`;

const Arrow = styled.span<{ $open: boolean }>`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  transform: rotate(${({ $open }) => ($open ? '90deg' : '0deg')});
  transition: transform 0.15s ease;
`;

const Count = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

const Hint = styled.span`
  margin-left: auto;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
  font-weight: 400;
`;

const Body = styled.div`
  padding-top: 8px;
`;

const Grid = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
`;

// Each redeemed reward shows as a small "stamp" — emoji-prominent, name
// truncated to 2 lines, redeemed-date in a muted footer. Slight rotation per
// stamp gives the collection a passport-stamp feel without overwhelming.
const Stamp = styled.button<{ $tilt: number }>`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  width: 88px;
  min-height: 78px;
  padding: 8px 6px;
  border: 1px dashed ${({ theme }) => theme.colors.border.secondary};
  border-radius: 8px;
  background: ${({ theme }) => theme.colors.bg.secondary};
  color: ${({ theme }) => theme.colors.text.secondary};
  cursor: pointer;
  font-family: inherit;
  text-align: center;
  opacity: 0.78;
  transform: rotate(${({ $tilt }) => $tilt}deg);
  transition: opacity 0.15s ease, transform 0.15s ease, border-color 0.15s ease;

  &:hover {
    opacity: 1;
    border-color: ${({ theme }) => theme.colors.border.primary};
    transform: rotate(0deg);
  }
`;

const StampEmoji = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes['2xl']};
  line-height: 1;
`;

const StampName = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  line-height: 1.2;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
`;

const StampDate = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

const EmptyHint = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.tertiary};
  padding: 8px 0;
`;

interface RedeemedHistoryProps {
  redeemed: RewardSticker[];
  onUnredeem?: (id: string) => void;
}

// Stable pseudo-random tilt per id so stamps don't reshuffle on every render.
function tiltFor(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0;
  return ((hash % 7) - 3) * 0.6; // ~ -1.8deg .. +1.8deg
}

function formatStampDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function RedeemedHistory({ redeemed, onUnredeem }: RedeemedHistoryProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  const sorted = useMemo(() => {
    return [...redeemed].sort((a, b) => {
      const aTime = a.redeemedAt ? new Date(a.redeemedAt).getTime() : 0;
      const bTime = b.redeemedAt ? new Date(b.redeemedAt).getTime() : 0;
      return bTime - aTime;
    });
  }, [redeemed]);

  return (
    <Section>
      <SectionHeader onClick={() => setOpen(!open)}>
        <Arrow $open={open}>&#9654;</Arrow>
        <SectionTitle>{t('rewards.redeemed')}</SectionTitle>
        <Count>({redeemed.length})</Count>
        {open && onUnredeem && redeemed.length > 0 && (
          <Hint>{t('rewards.unredeem_hint')}</Hint>
        )}
      </SectionHeader>
      {open && (
        <Body>
          {sorted.length === 0 ? (
            <EmptyHint>{t('rewards.empty_redeemed')}</EmptyHint>
          ) : (
            <Grid>
              {sorted.map((item) => (
                <Stamp
                  key={item.id}
                  type="button"
                  $tilt={tiltFor(item.id)}
                  title={`${item.rawText}${item.redeemedAt ? ` · ${new Date(item.redeemedAt).toLocaleString()}` : ''}`}
                  onDoubleClick={() => onUnredeem?.(item.id)}
                >
                  <StampEmoji>{item.emoji || '🎁'}</StampEmoji>
                  <StampName>{item.object || item.rawText}</StampName>
                  {item.redeemedAt && <StampDate>{formatStampDate(item.redeemedAt)}</StampDate>}
                </Stamp>
              ))}
            </Grid>
          )}
        </Body>
      )}
    </Section>
  );
}
