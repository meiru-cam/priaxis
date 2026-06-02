/**
 * AppFooter - Simple footer bar
 */

import styled from 'styled-components';
import { useTranslation } from '../../lib/i18n/useTranslation';

const FooterContainer = styled.footer`
  padding: 1rem 2rem;
  text-align: center;
  color: ${({ theme }) => theme.colors.text.tertiary};
  border-top: 1px solid ${({ theme }) => theme.colors.border.primary};
`;

export function AppFooter() {
    const { t } = useTranslation();

    return (
        <FooterContainer>
            {t('app.title')} | {t('app.subtitle')}
        </FooterContainer>
    );
}
