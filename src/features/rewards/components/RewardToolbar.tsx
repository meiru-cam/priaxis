import styled from 'styled-components';
import type { RewardVerb } from '../../../types/task';
import type { TranslationKey } from '../../../lib/i18n/translations';
import { useTranslation } from '../../../lib/i18n/useTranslation';
import { Button } from '../../../components/ui';

type VerbFilter = RewardVerb | 'all';

const VERBS: RewardVerb[] = ['eat', 'drink', 'buy', 'watch', 'play', 'rest', 'other'];

const VERB_KEY: Record<RewardVerb, TranslationKey> = {
  eat: 'rewards.verb.eat',
  drink: 'rewards.verb.drink',
  buy: 'rewards.verb.buy',
  watch: 'rewards.verb.watch',
  play: 'rewards.verb.play',
  rest: 'rewards.verb.rest',
  other: 'rewards.verb.other',
};

const ToolbarRow = styled.div`
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
  margin-bottom: 12px;
`;

const VisuallyHiddenLabel = styled.label`
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
`;

const FilterSelect = styled.select`
  padding: 9px 10px;
  border-radius: 8px;
  border: 1px solid ${({ theme }) => theme.colors.border.secondary};
  background: ${({ theme }) => theme.colors.input.bg};
  color: ${({ theme }) => theme.colors.input.text};
`;


const Spacer = styled.div`
  flex: 1;
`;

interface RewardToolbarProps {
  filter: VerbFilter;
  onFilterChange: (filter: VerbFilter) => void;
  onShuffle: () => void;
  onRedeemSelected: () => void;
  onDeleteSelected: () => void;
  selectedCount: number;
  hasAvailable: boolean;
}

export function RewardToolbar({
  filter,
  onFilterChange,
  onShuffle,
  onRedeemSelected,
  onDeleteSelected,
  selectedCount,
  hasAvailable,
}: RewardToolbarProps) {
  const { t } = useTranslation();

  return (
    <ToolbarRow>
      <VisuallyHiddenLabel htmlFor="reward-filter">{t('rewards.filter_label')}</VisuallyHiddenLabel>
      <FilterSelect
        id="reward-filter"
        name="reward-filter"
        value={filter}
        onChange={(e) => onFilterChange(e.target.value as VerbFilter)}
      >
        <option value="all">{t('rewards.filter_all')}</option>
        {VERBS.map((verb) => (
          <option key={verb} value={verb}>{t(VERB_KEY[verb])}</option>
        ))}
      </FilterSelect>
      <Button variant="secondary" onClick={onShuffle} disabled={!hasAvailable}>{t('rewards.shuffle_layout')}</Button>
      <Spacer />
      <Button variant="secondary" onClick={onRedeemSelected} disabled={selectedCount === 0}>{t('rewards.redeem_selected')}</Button>
      <Button variant="danger" onClick={onDeleteSelected} disabled={selectedCount === 0}>{t('rewards.delete_selected')}</Button>
    </ToolbarRow>
  );
}

export type { VerbFilter };
export { VERBS, VERB_KEY };
