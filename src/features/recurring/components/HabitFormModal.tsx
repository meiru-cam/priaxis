/**
 * HabitFormModal Component
 * Modal for creating and editing habits (daily + weekly).
 *
 * Note: this modal replaced both the legacy habit form and the recurring-task
 * form in v22. Weekly habits expose a day-of-week chip selector OR a
 * "targetDaysPerWeek" numeric input (mutually exclusive), and rewards are
 * sized by `effort` rather than free-form minutes.
 */

import { useState, useEffect, useMemo } from 'react';
import styled from 'styled-components';
import EmojiPicker, { Theme } from 'emoji-picker-react';
import type { EmojiClickData } from 'emoji-picker-react';
import { useTranslation } from '../../../lib/i18n/useTranslation';
import { Modal } from '../../../components/ui';
import {
  Form,
  FormGroup,
  FormRow,
  ButtonRow,
  Label,
  GroupLabel,
  FormInput as Input,
  FormTextarea as Textarea,
  FormSelect as Select,
  FormButton as Button,
  ToggleButton as FrequencyButton,
} from '../../../components/form';
import { useEffectiveTheme } from '../../../stores/ui-store';
import type { Habit, Effort } from '../../../types/task';
import { EFFORT_CONFIG } from '../../../constants/task';
import { getEffectiveSeasonStatus } from '../../../lib/hierarchy-status';
import { useGameStore } from '../../../stores/game-store';
import { selectActiveSeasons } from '../../../stores/selectors';
import type { TranslationKey } from '../../../lib/i18n/translations';

interface HabitFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (habitData: Partial<Habit>) => void;
  habit?: Habit | null;
}

// ==================== Modal-specific styles ====================

const CompactForm = styled(Form)`
  gap: 12px;
`;

const CompactFormRow = styled(FormRow)`
  gap: 12px;
`;

const EmojiContainer = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const EmojiButtonRow = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
`;

const SelectedEmojiPreview = styled.button`
  width: 46px;
  height: 46px;
  font-size: ${({ theme }) => theme.typography.sizes['2xl']};
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${({ theme }) => theme.colors.bg.tertiary};
  border: 1px solid ${({ theme }) => theme.colors.border.secondary};
  border-radius: 10px;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.accent.purple};
    background: ${({ theme }) => theme.colors.bg.secondary};
  }
`;

const EmojiHint = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

const FrequencySelector = styled.div`
  display: flex;
  gap: 6px;
`;

const DayChipRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
`;

const DayChip = styled.button<{ $selected: boolean }>`
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 1px solid ${({ theme, $selected }) =>
    $selected ? theme.colors.accent.purple : theme.colors.border.secondary};
  background: ${({ theme, $selected }) =>
    $selected ? theme.colors.accent.purple : 'transparent'};
  color: ${({ theme, $selected }) =>
    $selected ? 'white' : theme.colors.text.secondary};
  cursor: pointer;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  &:hover {
    border-color: ${({ theme }) => theme.colors.accent.purple};
  }
`;

const ModeSwitchRow = styled.label`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.secondary};
  cursor: pointer;
  margin-top: 4px;
`;

const AdvancedDetails = styled.details`
  margin-top: 0;
  > summary {
    cursor: pointer;
    font-size: ${({ theme }) => theme.typography.sizes.xs};
    color: ${({ theme }) => theme.colors.text.secondary};
    padding: 4px 0;
  }
  > div {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding-top: 6px;
  }
`;

const DAY_LABEL_KEYS: TranslationKey[] = [
  'weekly.day_sun',
  'weekly.day_mon',
  'weekly.day_tue',
  'weekly.day_wed',
  'weekly.day_thu',
  'weekly.day_fri',
  'weekly.day_sat',
];

const EFFORTS: Effort[] = ['quick', 'medium', 'long'];

export function HabitFormModal({
  isOpen,
  onClose,
  onSubmit,
  habit,
}: HabitFormModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [emoji, setEmoji] = useState('💪');
  const [frequencyType, setFrequencyType] = useState<'daily' | 'weekly'>('daily');
  const [targetPerDay, setTargetPerDay] = useState<number | string>(1);
  // For weekly habits the user picks specific days (chips) OR uses "any N days/week"
  // numeric. `weeklyMode` toggles between the two. Default for new weekly habits is
  // day-specific with Saturday selected.
  const [weeklyMode, setWeeklyMode] = useState<'specific' | 'any'>('specific');
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([6]);
  const [targetDaysPerWeek, setTargetDaysPerWeek] = useState<number | string>(3);
  const [effort, setEffort] = useState<Effort>('medium');
  const [seasonId, setSeasonId] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);

  // Advanced
  const [reminderTime, setReminderTime] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const { t } = useTranslation();
  const theme = useEffectiveTheme();

  const activeSeasons = useGameStore(selectActiveSeasons);
  const linkableSeasons = useMemo(
    () => activeSeasons.filter((season) => getEffectiveSeasonStatus(season) !== 'archived'),
    [activeSeasons]
  );

  // Reset form on open / habit-id change.
  useEffect(() => {
    if (habit) {
      setName(habit.name);
      setDescription(habit.description || '');
      setEmoji(habit.emoji || '💪');
      setFrequencyType(habit.frequencyType);
      setTargetPerDay(habit.targetPerDay || 1);
      const hasDays = Array.isArray(habit.daysOfWeek) && habit.daysOfWeek.length > 0;
      setWeeklyMode(hasDays ? 'specific' : habit.frequencyType === 'weekly' ? 'any' : 'specific');
      setDaysOfWeek(hasDays ? habit.daysOfWeek! : [6]);
      setTargetDaysPerWeek(habit.targetDaysPerWeek || 3);
      setEffort(habit.effort || 'medium');
      setSeasonId(habit.seasonId || '');
      setReminderTime(habit.reminderTime || '');
      setStartDate(habit.startDate || '');
      setEndDate(habit.endDate || '');
    } else {
      setName('');
      setDescription('');
      setEmoji('💪');
      setFrequencyType('daily');
      setTargetPerDay(1);
      setWeeklyMode('specific');
      setDaysOfWeek([6]);
      setTargetDaysPerWeek(3);
      setEffort('medium');
      setSeasonId('');
      setReminderTime('');
      setStartDate('');
      setEndDate('');
    }
  }, [isOpen, habit?.id]);

  const toggleDay = (day: number) => {
    setDaysOfWeek((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort(),
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const useSpecificDays = frequencyType === 'weekly' && weeklyMode === 'specific';
    const useTargetCount = frequencyType === 'weekly' && weeklyMode === 'any';

    const habitData: Partial<Habit> = {
      name: name.trim(),
      description: description.trim() || undefined,
      emoji,
      frequencyType,
      targetPerDay: frequencyType === 'daily' ? Number(targetPerDay) || 1 : undefined,
      daysOfWeek: useSpecificDays && daysOfWeek.length > 0 ? daysOfWeek : undefined,
      targetDaysPerWeek: useTargetCount ? Number(targetDaysPerWeek) || 1 : undefined,
      effort,
      seasonId: seasonId || undefined,
      reminderTime: reminderTime || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      active: true,
    };

    onSubmit(habitData);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={habit ? t('recurring.habit_edit') : t('recurring.habit_create')}
      size="sm"
    >
      <CompactForm onSubmit={handleSubmit}>
        <FormGroup>
          <Label htmlFor="habit-name">{t('recurring.habit_name')}</Label>
          <Input
            id="habit-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('recurring.habit_name_placeholder')}
            required
          />
        </FormGroup>

        <FormGroup>
          <GroupLabel>{t('recurring.icon_select')}</GroupLabel>
          <EmojiContainer
            onKeyDown={(e) => {
              const target = e.target as HTMLElement;
              const isTypingTarget =
                target instanceof HTMLInputElement ||
                target instanceof HTMLTextAreaElement ||
                target.isContentEditable;
              const isComposing = (e.nativeEvent as KeyboardEvent).isComposing;
              if (e.key === 'Enter' && !isTypingTarget && !isComposing) {
                e.preventDefault();
                e.stopPropagation();
              }
            }}
          >
            <EmojiButtonRow>
              <SelectedEmojiPreview type="button" onClick={() => setShowEmojiPicker(!showEmojiPicker)}>
                {emoji}
              </SelectedEmojiPreview>
              <EmojiHint>
                {showEmojiPicker ? t('recurring.icon_collapse') : t('recurring.icon_expand')}
              </EmojiHint>
            </EmojiButtonRow>

            {showEmojiPicker && (
              <EmojiPicker
                onEmojiClick={(emojiData: EmojiClickData) => {
                  setEmoji(emojiData.emoji);
                  setShowEmojiPicker(false);
                }}
                autoFocusSearch={false}
                theme={theme === 'dark' ? Theme.DARK : Theme.LIGHT}
                width="100%"
                height={280}
                previewConfig={{ showPreview: false }}
                lazyLoadEmojis={false}
              />
            )}
          </EmojiContainer>
        </FormGroup>

        <FormGroup>
          <GroupLabel>{t('recurring.freq_type')}</GroupLabel>
          <FrequencySelector role="radiogroup" aria-label={t('recurring.freq_type')}>
            <FrequencyButton
              id="freq-daily"
              type="button"
              $active={frequencyType === 'daily'}
              onClick={() => setFrequencyType('daily')}
              aria-pressed={frequencyType === 'daily'}
            >
              {t('recurring.freq_daily_label')}
            </FrequencyButton>
            <FrequencyButton
              id="freq-weekly"
              type="button"
              $active={frequencyType === 'weekly'}
              onClick={() => setFrequencyType('weekly')}
              aria-pressed={frequencyType === 'weekly'}
            >
              {t('recurring.freq_weekly_label')}
            </FrequencyButton>
          </FrequencySelector>
        </FormGroup>

        {frequencyType === 'daily' && (
          <FormGroup>
            <Label htmlFor="habit-target-per-day">{t('recurring.target_daily')}</Label>
            <Input
              id="habit-target-per-day"
              type="number"
              min="1"
              max="50"
              value={targetPerDay}
              onChange={(e) => {
                const val = e.target.value;
                if (val === '') setTargetPerDay('');
                else {
                  const num = parseInt(val);
                  if (!isNaN(num)) setTargetPerDay(num);
                }
              }}
              onBlur={() => {
                let val = Number(targetPerDay);
                if (isNaN(val) || val < 1) val = 1;
                if (val > 50) val = 50;
                setTargetPerDay(val);
              }}
            />
          </FormGroup>
        )}

        {frequencyType === 'weekly' && (
          <FormGroup>
            <GroupLabel>{t('recurring.repeat_days')}</GroupLabel>
            {weeklyMode === 'specific' ? (
              <DayChipRow role="group" aria-label={t('recurring.repeat_days')}>
                {DAY_LABEL_KEYS.map((key, idx) => (
                  <DayChip
                    key={idx}
                    type="button"
                    $selected={daysOfWeek.includes(idx)}
                    onClick={() => toggleDay(idx)}
                    aria-pressed={daysOfWeek.includes(idx)}
                  >
                    {t(key)}
                  </DayChip>
                ))}
              </DayChipRow>
            ) : (
              <Input
                id="habit-target-days-per-week"
                type="number"
                min="1"
                max="7"
                value={targetDaysPerWeek}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '') setTargetDaysPerWeek('');
                  else {
                    const num = parseInt(val);
                    if (!isNaN(num)) setTargetDaysPerWeek(num);
                  }
                }}
                onBlur={() => {
                  let val = Number(targetDaysPerWeek);
                  if (isNaN(val) || val < 1) val = 1;
                  if (val > 7) val = 7;
                  setTargetDaysPerWeek(val);
                }}
              />
            )}
            <ModeSwitchRow>
              <input
                type="checkbox"
                checked={weeklyMode === 'any'}
                onChange={(e) => setWeeklyMode(e.target.checked ? 'any' : 'specific')}
              />
              {t('recurring.weekly_mode_any')}
            </ModeSwitchRow>
          </FormGroup>
        )}

        <CompactFormRow>
          <FormGroup>
            <Label htmlFor="habit-effort">{t('task.label_effort')}</Label>
            <Select
              id="habit-effort"
              value={effort}
              onChange={(e) => setEffort(e.target.value as Effort)}
            >
              {EFFORTS.map((key) => (
                <option key={key} value={key}>
                  {EFFORT_CONFIG[key].icon} {t(EFFORT_CONFIG[key].labelKey)} ({t(EFFORT_CONFIG[key].timeKey)})
                </option>
              ))}
            </Select>
          </FormGroup>

          <FormGroup>
            <Label htmlFor="habit-season">{t('recurring.select_season')}</Label>
            <Select id="habit-season" value={seasonId} onChange={(e) => setSeasonId(e.target.value)}>
              <option value="">{t('recurring.select_season_placeholder')}</option>
              {linkableSeasons.map((season) => (
                <option key={season.id} value={season.id}>
                  {season.name}
                </option>
              ))}
            </Select>
          </FormGroup>
        </CompactFormRow>

        <AdvancedDetails>
          <summary>{t('common.advanced')}</summary>
          <div>
            <FormGroup>
              <Label htmlFor="habit-description">{t('recurring.desc_optional')}</Label>
              <Textarea
                id="habit-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t('recurring.desc_placeholder')}
              />
            </FormGroup>

            <FormGroup>
              <Label htmlFor="habit-reminder-time">{t('recurring.reminder_time')}</Label>
              <Input
                id="habit-reminder-time"
                type="time"
                value={reminderTime}
                onChange={(e) => setReminderTime(e.target.value)}
              />
            </FormGroup>

            <CompactFormRow>
              <FormGroup>
                <Label htmlFor="habit-start-date">{t('recurring.start_date')}</Label>
                <Input
                  id="habit-start-date"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </FormGroup>
              <FormGroup>
                <Label htmlFor="habit-end-date">{t('recurring.end_date')}</Label>
                <Input
                  id="habit-end-date"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </FormGroup>
            </CompactFormRow>
          </div>
        </AdvancedDetails>

        <ButtonRow>
          <Button type="button" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" $variant="primary">
            {habit ? t('common.save') : t('common.create')}
          </Button>
        </ButtonRow>
      </CompactForm>
    </Modal>
  );
}

export default HabitFormModal;
