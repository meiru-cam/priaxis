/**
 * DoD Completion Modal
 *
 * Shown when all Definition of Done checklist items are completed.
 * Allows user to confirm task completion or add more checklist items.
 */

import React, { useEffect, useState } from 'react';
import styled, { css } from 'styled-components';
import { Modal } from './ui/Modal';
import { ImeSafeTextareaBase } from './ui';
import { PixelProgressBar } from './PixelProgressBar';
import { useTranslation } from '../lib/i18n/useTranslation';

interface DoDCompletionModalProps {
    isOpen: boolean;
    taskTitle: string;
    checklistCount?: number;
    onConfirmComplete: () => void;
    onAddMore: (newItems: string[]) => void;
    onCancel: () => void;
}

const TaskName = styled.div`
    font-size: ${({ theme }) => theme.typography.sizes.sm};
    color: ${({ theme }) => theme.colors.text.secondary};
    background: rgba(255, 255, 255, 0.05);
    padding: 8px 12px;
    border-radius: 8px;
    margin: 0 auto 16px;
    text-align: center;
    max-width: 100%;
`;

const ProgressSection = styled.div`
    margin: 16px 0;
`;

const ButtonGroup = styled.div`
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-top: 20px;
`;

const Button = styled.button<{ $variant?: 'primary' | 'secondary' | 'ghost' }>`
    padding: 12px 18px;
    border-radius: 10px;
    border: none;
    font-size: ${({ theme }) => theme.typography.sizes.sm};
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s ease;

    ${props => {
        switch (props.$variant) {
            case 'primary':
                return css`
                    background: linear-gradient(135deg, #22c55e 0%, #16a34a 100%);
                    color: white;
                    &:hover { transform: translateY(-2px); }
                `;
            case 'secondary':
                return css`
                    background: rgba(139, 92, 246, 0.2);
                    color: #a78bfa;
                    border: 1px solid rgba(139, 92, 246, 0.3);
                    &:hover { background: rgba(139, 92, 246, 0.3); }
                `;
            default:
                return css`
                    background: transparent;
                    color: ${props.theme.colors.text.secondary};
                    &:hover { color: ${props.theme.colors.text.primary}; }
                `;
        }
    }}
`;

const AddMoreSection = styled.div`
    margin-top: 8px;
`;

const TextArea = styled(ImeSafeTextareaBase)`
    width: 100%;
    min-height: 80px;
    padding: 12px;
    border: 1px solid ${({ theme }) => theme.colors.border.primary};
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.05);
    color: ${({ theme }) => theme.colors.text.primary};
    font-size: ${({ theme }) => theme.typography.sizes.sm};
    resize: vertical;

    &:focus {
        outline: none;
        border-color: #8b5cf6;
    }

    &::placeholder {
        color: ${({ theme }) => theme.colors.text.tertiary};
    }
`;

const Hint = styled.p`
    font-size: ${({ theme }) => theme.typography.sizes.xs};
    color: ${({ theme }) => theme.colors.text.tertiary};
    margin: 8px 0 0 0;
`;

export const DoDCompletionModal: React.FC<DoDCompletionModalProps> = ({
    isOpen,
    taskTitle,
    checklistCount = 5,
    onConfirmComplete,
    onAddMore,
    onCancel,
}) => {
    const { t } = useTranslation();
    const [showAddMore, setShowAddMore] = useState(false);
    const [newItemsText, setNewItemsText] = useState('');

    // Reset on close so a subsequent open (for a different task) doesn't
    // inherit the previous typed-but-unconfirmed extra checklist items.
    useEffect(() => {
        if (!isOpen) {
            setShowAddMore(false);
            setNewItemsText('');
        }
    }, [isOpen]);

    const handleAddMore = () => {
        const items = newItemsText
            .split('\n')
            .map(line => line.trim())
            .filter(line => line.length > 0);

        if (items.length > 0) {
            onAddMore(items);
            setNewItemsText('');
            setShowAddMore(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onCancel}
            size="sm"
            title={`🎉 ${t('dod.modal.all_done_title')}`}
        >
            <TaskName>📋 {taskTitle}</TaskName>

            <ProgressSection>
                <PixelProgressBar value={checklistCount} max={checklistCount} size="medium" />
            </ProgressSection>

            {showAddMore ? (
                <AddMoreSection>
                    <TextArea
                        value={newItemsText}
                        onChange={e => setNewItemsText(e.target.value)}
                        placeholder={t('dod.modal.add_more_placeholder')}
                        autoFocus
                    />
                    <Hint>{t('dod.modal.add_more_hint')}</Hint>
                    <ButtonGroup>
                        <Button $variant="secondary" onClick={handleAddMore}>
                            {t('dod.modal.btn_add_these')}
                        </Button>
                        <Button $variant="ghost" onClick={() => setShowAddMore(false)}>
                            {t('common.back')}
                        </Button>
                    </ButtonGroup>
                </AddMoreSection>
            ) : (
                <ButtonGroup>
                    <Button $variant="primary" onClick={onConfirmComplete}>
                        {t('dod.modal.btn_mark_complete')}
                    </Button>
                    <Button $variant="secondary" onClick={() => setShowAddMore(true)}>
                        {t('dod.modal.btn_add_more')}
                    </Button>
                    <Button $variant="ghost" onClick={onCancel}>
                        {t('dod.modal.btn_later')}
                    </Button>
                </ButtonGroup>
            )}
        </Modal>
    );
};

export default DoDCompletionModal;
