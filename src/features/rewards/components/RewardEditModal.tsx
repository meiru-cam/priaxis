import { useState, useEffect } from 'react';
import styled from 'styled-components';
import type { RewardSticker, RewardVerb } from '../../../types/task';
import { useTranslation } from '../../../lib/i18n/useTranslation';
import { Modal } from '../../../components/ui/Modal';
import { VERBS, VERB_KEY } from './RewardToolbar';

const EditLayout = styled.div`
  display: grid;
  gap: 10px;
`;

const EditRow = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) 140px 120px 120px;
  gap: 8px;

  @media (max-width: 900px) {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }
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

const Input = styled.input`
  flex: 1;
  min-width: 0;
  width: 100%;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid ${({ theme }) => theme.colors.border.secondary};
  background: ${({ theme }) => theme.colors.input.bg};
  color: ${({ theme }) => theme.colors.input.text};
`;

const Select = styled.select`
  padding: 9px 10px;
  border-radius: 8px;
  border: 1px solid ${({ theme }) => theme.colors.border.secondary};
  background: ${({ theme }) => theme.colors.input.bg};
  color: ${({ theme }) => theme.colors.input.text};
`;

const EmojiRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const EmojiInput = styled(Input)`
  max-width: 80px;
  text-align: center;
  font-size: ${({ theme }) => theme.typography.sizes.xl};
`;

const EmojiHint = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

const SourceTask = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.tertiary};
  padding: 6px 0;
`;

const Actions = styled.div`
  display: flex;
  gap: 8px;
  justify-content: flex-end;
  flex-wrap: wrap;
`;

const Button = styled.button`
  padding: 9px 12px;
  border-radius: 8px;
  border: 1px solid ${({ theme }) => theme.colors.border.secondary};
  background: ${({ theme }) => theme.colors.bg.secondary};
  color: ${({ theme }) => theme.colors.text.primary};
  cursor: pointer;
`;

interface RewardEditModalProps {
  sticker: RewardSticker | null;
  onClose: () => void;
  onSave: (id: string, updates: {
    rawText: string;
    verb: RewardVerb;
    object: string;
    quantity?: number;
    unit?: string;
    emoji?: string;
  }) => void;
}

export function RewardEditModal({ sticker, onClose, onSave }: RewardEditModalProps) {
  const { t } = useTranslation();
  const [rawText, setRawText] = useState('');
  const [verb, setVerb] = useState<RewardVerb>('other');
  const [object, setObject] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState('');
  const [emoji, setEmoji] = useState('');

  useEffect(() => {
    if (sticker) {
      setRawText(sticker.rawText || '');
      setVerb(sticker.verb);
      setObject(sticker.object || '');
      setQuantity(sticker.quantity ? String(sticker.quantity) : '');
      setUnit(sticker.unit || '');
      setEmoji(sticker.emoji || '');
    }
  }, [sticker]);

  const handleSave = () => {
    if (!sticker) return;
    const trimmedRaw = rawText.trim();
    const trimmedObject = object.trim();
    if (!trimmedRaw && !trimmedObject) return;
    const quantityNumber = quantity.trim() ? Number(quantity) : undefined;
    onSave(sticker.id, {
      rawText: trimmedRaw || trimmedObject,
      verb,
      object: trimmedObject || trimmedRaw,
      quantity: quantityNumber && quantityNumber > 0 ? quantityNumber : undefined,
      unit: unit.trim() || undefined,
      emoji: emoji.trim() || undefined,
    });
    onClose();
  };

  return (
    <Modal
      isOpen={!!sticker}
      onClose={onClose}
      title={t('rewards.edit_title')}
      size="sm"
    >
      <EditLayout>
        <EditRow>
          <div>
            <VisuallyHiddenLabel htmlFor="reward-edit-raw">{t('rewards.edit_raw_label')}</VisuallyHiddenLabel>
            <Input
              id="reward-edit-raw"
              name="reward-edit-raw"
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={t('rewards.edit_raw')}
            />
          </div>
          <div>
            <VisuallyHiddenLabel htmlFor="reward-edit-verb">{t('rewards.edit_verb_label')}</VisuallyHiddenLabel>
            <Select
              id="reward-edit-verb"
              name="reward-edit-verb"
              value={verb}
              onChange={(e) => setVerb(e.target.value as RewardVerb)}
            >
              {VERBS.map((v) => (
                <option key={v} value={v}>{t(VERB_KEY[v])}</option>
              ))}
            </Select>
          </div>
          <div>
            <VisuallyHiddenLabel htmlFor="reward-edit-quantity">{t('rewards.edit_quantity_label')}</VisuallyHiddenLabel>
            <Input
              id="reward-edit-quantity"
              name="reward-edit-quantity"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value.replace(/[^\d]/g, ''))}
              placeholder={t('rewards.edit_quantity')}
            />
          </div>
          <div>
            <VisuallyHiddenLabel htmlFor="reward-edit-unit">{t('rewards.edit_unit_label')}</VisuallyHiddenLabel>
            <Input
              id="reward-edit-unit"
              name="reward-edit-unit"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder={t('rewards.edit_unit')}
            />
          </div>
        </EditRow>
        <VisuallyHiddenLabel htmlFor="reward-edit-object">{t('rewards.edit_object_label')}</VisuallyHiddenLabel>
        <Input
          id="reward-edit-object"
          name="reward-edit-object"
          value={object}
          onChange={(e) => setObject(e.target.value)}
          placeholder={t('rewards.edit_object')}
        />
        <EmojiRow>
          <VisuallyHiddenLabel htmlFor="reward-edit-emoji">Emoji</VisuallyHiddenLabel>
          <EmojiInput
            id="reward-edit-emoji"
            name="reward-edit-emoji"
            value={emoji}
            onChange={(e) => setEmoji(e.target.value)}
            placeholder="🍕"
          />
          <EmojiHint>{t('rewards.edit_emoji_hint')}</EmojiHint>
        </EmojiRow>
        {sticker?.sourceTaskName && (
          <SourceTask>
            {t('rewards.source_task').replace('{task}', sticker.sourceTaskName)}
          </SourceTask>
        )}
        <Actions>
          <Button onClick={onClose}>{t('rewards.edit_cancel')}</Button>
          <Button onClick={handleSave}>{t('rewards.edit_save')}</Button>
        </Actions>
      </EditLayout>
    </Modal>
  );
}
