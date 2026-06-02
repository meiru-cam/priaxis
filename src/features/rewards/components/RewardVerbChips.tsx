import styled from 'styled-components';
import type { RewardVerb } from '../../../types/task';
import { useTranslation } from '../../../lib/i18n/useTranslation';
import { VERBS, VERB_KEY } from './RewardToolbar';
import { VERB_DEFAULT_EMOJI } from '../lib/reward-emoji-map';

const ChipRow = styled.div`
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 8px;
`;

const Chip = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  border: 1px solid ${({ theme }) => theme.colors.border.secondary};
  border-radius: 999px;
  padding: 4px 8px;
  color: ${({ theme }) => theme.colors.text.tertiary};
  display: flex;
  align-items: center;
  gap: 4px;
`;

interface RewardVerbChipsProps {
  counts: Record<RewardVerb, number>;
}

export function RewardVerbChips({ counts }: RewardVerbChipsProps) {
  const { t } = useTranslation();

  return (
    <ChipRow>
      {VERBS.map((verb) => (
        <Chip key={verb}>
          {VERB_DEFAULT_EMOJI[verb]} {t(VERB_KEY[verb])}: {counts[verb]}
        </Chip>
      ))}
    </ChipRow>
  );
}
