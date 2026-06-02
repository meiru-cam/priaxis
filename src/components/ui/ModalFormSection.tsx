import styled from 'styled-components';
import { MODAL_FORM_TOKENS, MODAL_DESIGN_TOKENS } from '../../styles/modalFormTokens';

export const ModalFormSection = styled.section`
  margin-bottom: ${MODAL_FORM_TOKENS.sectionMarginBottom};
  background: ${({ theme }) => theme.colors.bg.secondary};
  padding: ${MODAL_FORM_TOKENS.sectionPadding};
  border-radius: ${MODAL_DESIGN_TOKENS.section.radius};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
`;

export const ModalFormSectionTitle = styled.div`
  margin-bottom: ${MODAL_FORM_TOKENS.sectionTitleMarginBottom};
  font-size: ${MODAL_DESIGN_TOKENS.section.titleSize};
  font-weight: ${MODAL_DESIGN_TOKENS.section.titleWeight};
  color: ${({ theme }) => theme.colors.text.primary};
  overflow-wrap: break-word;
  word-break: break-word;
`;

export const ModalFormDividerSection = styled.section`
  margin-top: ${MODAL_FORM_TOKENS.sectionTopMargin};
  border-top: 1px solid ${({ theme }) => theme.colors.border.primary};
  padding-top: ${MODAL_FORM_TOKENS.sectionTopPadding};
`;
