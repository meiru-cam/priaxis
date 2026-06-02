/**
 * FormPrimitives - Shared styled-components for all form modals
 *
 * Replaces the duplicated Form, FormGroup, Label, Input, Textarea, Select,
 * FormRow, ButtonRow, Button definitions that were copy-pasted across
 * TaskFormModal, QuestFormModal, SeasonWizardModal, and HabitFormModal.
 */

import styled from 'styled-components';
import { ImeSafeInputBase, ImeSafeTextareaBase } from '../ui/Input';
import { MODAL_DESIGN_TOKENS } from '../../styles/modalFormTokens';

// ==================== Layout ====================

export const Form = styled.form`
  display: flex;
  flex-direction: column;
  gap: 20px;
`;

export const FormGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
`;

export const FormRow = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;

  @media (max-width: 480px) {
    grid-template-columns: 1fr;
  }
`;

export const ButtonRow = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 8px;
`;

// ==================== Typography ====================

export const Label = styled.label`
  font-size: ${MODAL_DESIGN_TOKENS.field.labelSize};
  font-weight: 500;
  color: ${({ theme }) => theme.colors.text.secondary};
`;

export const GroupLabel = styled.div`
  font-size: ${MODAL_DESIGN_TOKENS.field.labelSize};
  font-weight: 500;
  color: ${({ theme }) => theme.colors.text.secondary};
`;

export const ValidationErrorText = styled.p`
  margin: 8px 0 0;
  color: ${({ theme }) => theme.colors.status.danger.text};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
`;

// ==================== Inputs ====================

export const FormInput = styled(ImeSafeInputBase)`
  min-height: ${MODAL_DESIGN_TOKENS.field.controlHeight};
  padding: 8px 12px;
  border: 1px solid ${({ theme }) => theme.colors.input.border};
  border-radius: ${MODAL_DESIGN_TOKENS.field.controlRadius};
  background: ${({ theme }) => theme.colors.input.bg};
  color: ${({ theme }) => theme.colors.input.text};
  font-size: ${MODAL_DESIGN_TOKENS.field.controlFontSize};
  transition: all 0.2s ease;

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.accent.purple};
    box-shadow: 0 0 0 3px rgba(139, 92, 246, 0.1);
  }

  &::placeholder {
    color: ${({ theme }) => theme.colors.input.placeholder};
  }
`;

export const FormTextarea = styled(ImeSafeTextareaBase)`
  padding: 8px 12px;
  border: 1px solid ${({ theme }) => theme.colors.input.border};
  border-radius: ${MODAL_DESIGN_TOKENS.field.controlRadius};
  background: ${({ theme }) => theme.colors.input.bg};
  color: ${({ theme }) => theme.colors.input.text};
  font-size: ${MODAL_DESIGN_TOKENS.field.controlFontSize};
  resize: vertical;
  min-height: 72px;
  transition: all 0.2s ease;

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.accent.purple};
    box-shadow: 0 0 0 3px rgba(139, 92, 246, 0.1);
  }

  &::placeholder {
    color: ${({ theme }) => theme.colors.input.placeholder};
  }
`;

export const FormSelect = styled.select`
  min-height: ${MODAL_DESIGN_TOKENS.field.controlHeight};
  width: 100%;
  padding: 8px 12px;
  border: 1px solid ${({ theme }) => theme.colors.input.border};
  border-radius: ${MODAL_DESIGN_TOKENS.field.controlRadius};
  background: ${({ theme }) => theme.colors.input.bg};
  color: ${({ theme }) => theme.colors.input.text};
  font-size: ${MODAL_DESIGN_TOKENS.field.controlFontSize};
  cursor: pointer;
  transition: all 0.2s ease;
  overflow: hidden;
  text-overflow: ellipsis;

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.accent.purple};
  }
`;

// ==================== Buttons ====================

export const FormButton = styled.button<{ $variant?: 'primary' | 'secondary' }>`
  min-height: ${MODAL_DESIGN_TOKENS.field.controlHeight};
  padding: 8px 16px;
  border: none;
  border-radius: ${MODAL_DESIGN_TOKENS.field.controlRadius};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;

  ${({ $variant, theme }) =>
        $variant === 'primary'
            ? `
          background: ${theme.colors.accent.purple};
          color: white;

          &:hover {
            background: ${theme.colors.accent.purple}e6;
          }
        `
            : `
          background: ${theme.colors.bg.tertiary};
          color: ${theme.colors.text.secondary};

          &:hover {
            background: ${theme.colors.bg.secondary};
          }
        `}

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

// ==================== Misc ====================

export const QuickDateRow = styled.div`
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 6px;
`;

export const QuickDateButton = styled.button`
  padding: 4px 10px;
  border: 1px solid ${({ theme }) => theme.colors.border.secondary};
  border-radius: 6px;
  background: ${({ theme }) => theme.colors.bg.tertiary};
  color: ${({ theme }) => theme.colors.text.secondary};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.accent.purple};
    color: ${({ theme }) => theme.colors.accent.purple};
  }
`;

export const ToggleButton = styled.button<{ $active: boolean }>`
  padding: 10px;
  border: 1px solid ${({ theme, $active }) =>
        $active ? theme.colors.accent.purple : theme.colors.border.secondary};
  border-radius: 8px;
  background: ${({ $active }) =>
        $active ? 'rgba(139, 92, 246, 0.1)' : 'transparent'};
  color: ${({ theme, $active }) =>
        $active ? theme.colors.accent.purple : theme.colors.text.secondary};
  cursor: pointer;
  transition: all 0.2s ease;
  font-size: ${({ theme }) => theme.typography.sizes.sm};

  &:hover {
    border-color: ${({ theme }) => theme.colors.accent.purple};
  }
`;
