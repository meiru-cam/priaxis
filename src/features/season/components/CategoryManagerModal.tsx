/**
 * CategoryManagerModal Component
 * Modal for managing quest/season categories
 */

import { useState } from 'react';
import styled, { useTheme } from 'styled-components';
import { Modal, Button, ConfirmModal, ImeSafeInputBase } from '../../../components/ui';
import type { Category } from '../../../types/task';
import { useTranslation } from '../../../lib/i18n/useTranslation';
import { getCategoryColor } from '../../../lib/category-colors';
import type { Theme } from '../../../styles/theme';

interface CategoryManagerModalProps {
    isOpen: boolean;
    onClose: () => void;
    categories: Category[];
    onAdd: (category: Omit<Category, 'id'>) => void;
    onUpdate: (id: string, updates: Partial<Category>) => void;
    onDelete: (id: string) => void;
}

const Container = styled.div`
  display: flex;
  flex-direction: column;
  gap: 14px;
`;

const CategoryList = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
`;

const CategoryBadge = styled.div<{ $color: string }>`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 4px 4px 8px;
  background: ${({ $color }) => `${$color}1a`};
  border: 1px solid ${({ $color }) => `${$color}55`};
  border-radius: 999px;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  line-height: 1;
  color: ${({ theme }) => theme.colors.text.primary};
  transition: background 0.15s, border-color 0.15s;

  &:hover {
    background: ${({ $color }) => `${$color}26`};
    border-color: ${({ $color }) => $color};
  }
`;

const BadgeIcon = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.base};
  line-height: 1;
`;

const BadgeName = styled.span`
  font-weight: 500;
`;

const BadgeActions = styled.div`
  display: inline-flex;
  margin-left: 4px;
  gap: 1px;
`;

const ActionButton = styled.button`
  width: 18px;
  height: 18px;
  padding: 0;
  border: none;
  background: transparent;
  color: ${({ theme }) => theme.colors.text.tertiary};
  cursor: pointer;
  border-radius: 50%;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background 0.15s, color 0.15s;

  &:hover {
    background: ${({ theme }) => theme.colors.bg.secondary};
    color: ${({ theme }) => theme.colors.text.primary};
  }
`;

const DeleteButton = styled(ActionButton)`
  &:hover {
    background: ${({ theme }) => theme.colors.status.danger.bg};
    color: ${({ theme }) => theme.colors.status.danger.text};
  }
`;

const Form = styled.form`
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 16px;
  background: ${({ theme }) => theme.colors.bg.secondary};
  border-radius: 12px;
  border: 1px dashed ${({ theme }) => theme.colors.border.secondary};
`;

const FormTitle = styled.h4`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.sizes.base};
  color: ${({ theme }) => theme.colors.text.secondary};
`;

const FormGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const Label = styled.label`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: 500;
  color: ${({ theme }) => theme.colors.text.secondary};
`;

const GroupLabel = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: 500;
  color: ${({ theme }) => theme.colors.text.secondary};
`;

const Input = styled(ImeSafeInputBase)`
  padding: 8px 12px;
  border: 1px solid ${({ theme }) => theme.colors.input.border};
  border-radius: 8px;
  background: ${({ theme }) => theme.colors.input.bg};
  color: ${({ theme }) => theme.colors.input.text};
  font-size: ${({ theme }) => theme.typography.sizes.base};

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.accent.purple};
  }
`;

const ColorGrid = styled.div`
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
`;

const ColorOption = styled.button<{ $color: string; $selected: boolean }>`
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: ${({ $color }) => $color};
  border: 2px solid ${({ $selected }) => ($selected ? 'white' : 'transparent')};
  box-shadow: ${({ $selected }) => ($selected ? '0 0 0 2px #8b5cf6' : 'none')};
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    transform: scale(1.1);
  }
`;

const colors = [
    '#3b82f6', // blue
    '#10b981', // green
    '#f59e0b', // yellow
    '#ef4444', // red
    '#8b5cf6', // purple
    '#ec4899', // pink
    '#6366f1', // indigo
    '#14b8a6', // teal
    '#f97316', // orange
    '#84cc16', // lime
];

export function CategoryManagerModal({
    isOpen,
    onClose,
    categories,
    onAdd,
    onUpdate,
    onDelete,
}: CategoryManagerModalProps) {
    const { t, language } = useTranslation();
    const theme = useTheme() as Theme;
    const [editingId, setEditingId] = useState<string | null>(null);
    const [name, setName] = useState('');
    const [nameEn, setNameEn] = useState('');
    const [icon, setIcon] = useState('📌');
    const [color, setColor] = useState('#3b82f6');
    const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
    const [deletingId, setDeletingId] = useState<string | null>(null);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!name.trim()) return;

        if (editingId) {
            onUpdate(editingId, { name, nameEn: nameEn.trim() || undefined, icon, color });
            setEditingId(null);
        } else {
            onAdd({ name, nameEn: nameEn.trim() || undefined, icon, color });
        }
        resetForm();
    };

    const handleEdit = (cat: Category) => {
        setEditingId(cat.id);
        setName(cat.name);
        setNameEn(cat.nameEn || '');
        setIcon(cat.icon);
        setColor(cat.color || getCategoryColor(theme, cat.id));
    };

    const handleDeleteClick = (id: string) => {
        setDeletingId(id);
        setIsDeleteModalOpen(true);
    };

    const confirmDelete = () => {
        if (deletingId) {
            onDelete(deletingId);
            setDeletingId(null);
        }
        setIsDeleteModalOpen(false);
    };

    const resetForm = () => {
        setEditingId(null);
        setName('');
        setNameEn('');
        setIcon('📌');
        setColor('#3b82f6');
    };

    return (
        <>
            <Modal
                isOpen={isOpen}
                onClose={onClose}
                title={t('season.value_modal.title')}
                size="md"
            >
                <Container>
                    <Form onSubmit={handleSubmit}>
                        <FormTitle>{editingId ? t('season.value_modal.edit') : t('season.value_modal.add')}</FormTitle>
                        <div style={{ display: 'grid', gridTemplateColumns: '80px 1fr 1fr', gap: 12 }}>
                            <FormGroup>
                                <Label htmlFor="season-category-icon">{t('season.value_modal.icon')}</Label>
                                <Input
                                    id="season-category-icon"
                                    name="icon"
                                    value={icon}
                                    onChange={(e) => setIcon(e.target.value)}
                                    placeholder={t('season.value_modal.icon_placeholder')}
                                    style={{ textAlign: 'center' }}
                                />
                            </FormGroup>
                            <FormGroup>
                                <Label htmlFor="season-category-name">{t('season.value_modal.name')}</Label>
                                <Input
                                    id="season-category-name"
                                    name="name"
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    placeholder={t('season.value_modal.name_placeholder')}
                                />
                            </FormGroup>
                            <FormGroup>
                                <Label htmlFor="season-category-name-en">{t('season.value_modal.name_en')}</Label>
                                <Input
                                    id="season-category-name-en"
                                    name="nameEn"
                                    value={nameEn}
                                    onChange={(e) => setNameEn(e.target.value)}
                                    placeholder={t('season.value_modal.name_en_placeholder')}
                                />
                            </FormGroup>
                        </div>
                        <FormGroup>
                            <GroupLabel>{t('season.value_modal.color')}</GroupLabel>
                            <ColorGrid>
                                {colors.map((c) => (
                                    <ColorOption
                                        key={c}
                                        type="button"
                                        $color={c}
                                        $selected={color === c}
                                        onClick={() => setColor(c)}
                                    />
                                ))}
                            </ColorGrid>
                        </FormGroup>
                        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 8 }}>
                            {editingId && (
                                <Button type="button" variant="secondary" size="sm" onClick={resetForm}>
                                    {t('common.cancel')}
                                </Button>
                            )}
                            <Button type="submit" size="sm">
                                {editingId ? t('common.save') : t('common.create')}
                            </Button>
                        </div>
                    </Form>

                    <CategoryList>
                        {categories.map((cat) => {
                            const color = cat.color || getCategoryColor(theme, cat.id);
                            return (
                                <CategoryBadge key={cat.id} $color={color}>
                                    <BadgeIcon>{cat.icon}</BadgeIcon>
                                    <BadgeName>{language === 'en' ? (cat.nameEn || cat.name) : cat.name}</BadgeName>
                                    <BadgeActions>
                                        <ActionButton onClick={() => handleEdit(cat)} title={t('cmd.edit_task')}>
                                            ✏️
                                        </ActionButton>
                                        <DeleteButton onClick={() => handleDeleteClick(cat.id)} title={t('daily.delete_btn')}>
                                            🗑️
                                        </DeleteButton>
                                    </BadgeActions>
                                </CategoryBadge>
                            );
                        })}
                    </CategoryList>
                </Container>
            </Modal>

            <ConfirmModal
                isOpen={isDeleteModalOpen}
                onClose={() => setIsDeleteModalOpen(false)}
                onConfirm={confirmDelete}
                title={t('season.value_modal.delete_title')}
                message={t('season.value_modal.delete_message')}
                variant="danger"
                confirmText={t('daily.delete_btn')}
            />
        </>
    );
}
