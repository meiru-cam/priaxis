import {
  FormGroup,
  FormRow,
  Label,
  GroupLabel,
  FormInput as Input,
} from '../../../../components/form';
import { ModalFormSection, ModalFormSectionTitle } from '../../../../components/ui';
import { useTranslation } from '../../../../lib/i18n/useTranslation';
import type { Category } from '../../../../types/task';
import {
  CategoryButton,
  CategoryIcon,
  CategorySelector,
  CompactTextarea,
  DateDivider,
  DateRangeRow,
  Form,
  SmartFullRow,
  SmartGroup,
  SmartRow,
} from '../SeasonWizardModal.styles';

interface Step1BasicSmartProps {
  name: string;
  setName: (v: string) => void;
  description: string;
  setDescription: (v: string) => void;
  category: string;
  setCategory: (v: string) => void;
  startDate: string;
  setStartDate: (v: string) => void;
  endDate: string;
  setEndDate: (v: string) => void;
  important: boolean;
  setImportant: (v: boolean) => void;
  context: string;
  setContext: (v: string) => void;
  attainable: string;
  setAttainable: (v: string) => void;
  motivation: string;
  setMotivation: (v: string) => void;
  reward: string;
  setReward: (v: string) => void;
  rewardTitle: string;
  setRewardTitle: (v: string) => void;
  categories: Category[];
  localizedCategoryName: (id: string, fallbackName?: string) => string;
}

export function Step1BasicSmart({
  name,
  setName,
  description,
  setDescription,
  category,
  setCategory,
  startDate,
  setStartDate,
  endDate,
  setEndDate,
  important,
  setImportant,
  context,
  setContext,
  attainable,
  setAttainable,
  motivation,
  setMotivation,
  reward,
  setReward,
  rewardTitle,
  setRewardTitle,
  categories,
  localizedCategoryName,
}: Step1BasicSmartProps) {
  const { t } = useTranslation();

  return (
    <Form>
      <FormGroup>
        <Label htmlFor="season-name">{t('season.label_name')}</Label>
        <Input
          id="season-name"
          name="name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t('season.placeholder_name')}
        />
      </FormGroup>

      <ModalFormSection>
        <ModalFormSectionTitle>{t('season.smart_planning')}</ModalFormSectionTitle>
        <SmartGroup>
          <FormGroup>
            <Label htmlFor="season-specific">{t('season.label_specific')}</Label>
            <CompactTextarea
              id="season-specific"
              name="context"
              value={context}
              onChange={(e) => setContext(e.target.value)}
              placeholder={t('season.placeholder_specific')}
              rows={2}
            />
          </FormGroup>

          <FormGroup>
            <Label htmlFor="season-measurable">{t('season.label_measurable')}</Label>
            <CompactTextarea
              id="season-measurable"
              name="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t('season.placeholder_measurable')}
              rows={2}
            />
          </FormGroup>

          <FormGroup>
            <Label htmlFor="season-attainable">{t('season.label_attainable')}</Label>
            <CompactTextarea
              id="season-attainable"
              name="attainable"
              value={attainable}
              onChange={(e) => setAttainable(e.target.value)}
              placeholder={t('season.placeholder_attainable')}
              rows={2}
            />
          </FormGroup>

          <FormGroup>
            <Label htmlFor="season-motivation">{t('motivation.label')}</Label>
            <CompactTextarea
              id="season-motivation"
              name="motivation"
              value={motivation}
              onChange={(e) => setMotivation(e.target.value)}
              placeholder={t('motivation.placeholder')}
              rows={2}
            />
          </FormGroup>

          <SmartFullRow>
            <SmartRow>
              <FormGroup>
                <Label>{t('season.label_relevant')}</Label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={important}
                    onChange={(e) => setImportant(e.target.checked)}
                  />
                  {important ? '⭐ Important' : '○ Not important'}
                </label>
              </FormGroup>
              <FormGroup>
                <Label htmlFor="season-start-date">{t('season.label_time_bound')}</Label>
                <DateRangeRow>
                  <Input
                    id="season-start-date"
                    name="startDate"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    placeholder={t('season.placeholder_start')}
                    style={{ flex: 1, minWidth: 0 }}
                  />
                  <DateDivider>~</DateDivider>
                  <Input
                    id="season-end-date"
                    name="endDate"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    placeholder={t('season.placeholder_end')}
                    style={{ flex: 1, minWidth: 0 }}
                  />
                </DateRangeRow>
              </FormGroup>
            </SmartRow>
          </SmartFullRow>

          <SmartFullRow>
            <FormGroup>
              <GroupLabel>{t('season.label_value')}</GroupLabel>
              <CategorySelector>
                {categories.map((cat) => (
                  <CategoryButton
                    key={cat.id}
                    $active={category === cat.id}
                    $color={cat.color}
                    onClick={() => setCategory(cat.id)}
                    type="button"
                  >
                    <CategoryIcon>{cat.icon}</CategoryIcon>
                    {localizedCategoryName(cat.id, cat.name)}
                  </CategoryButton>
                ))}
              </CategorySelector>
            </FormGroup>
          </SmartFullRow>
        </SmartGroup>
      </ModalFormSection>

      <FormRow>
        <FormGroup>
          <Label htmlFor="season-reward">{t('reward.label')}</Label>
          <Input
            id="season-reward"
            name="reward"
            type="text"
            value={reward}
            onChange={(e) => setReward(e.target.value)}
            placeholder={t('reward.placeholder')}
          />
        </FormGroup>
        <FormGroup>
          <Label htmlFor="season-reward-title">{t('season.label_reward_title')}</Label>
          <Input
            id="season-reward-title"
            name="rewardTitle"
            type="text"
            value={rewardTitle}
            onChange={(e) => setRewardTitle(e.target.value)}
            placeholder={t('season.placeholder_reward_title')}
          />
        </FormGroup>
      </FormRow>
    </Form>
  );
}
