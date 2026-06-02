/**
 * AppHeader - Logo, quotes, and toolbar buttons
 *
 * Extracted from App.tsx. Replaces inline styles with styled-components.
 */

import { lazy, Suspense, useState } from 'react';
import styled, { useTheme } from 'styled-components';
import { useUIStore } from '../../stores';
import { ClaudeCodeHintCard } from '../ClaudeCodeHintCard';
import { useTranslation } from '../../lib/i18n/useTranslation';

const StatusIndicator = lazy(() => import('../../features/planner').then((m) => ({ default: m.StatusIndicator })));

// ==================== Styled Components ====================

const HeaderContainer = styled.header`
  padding: 0.4rem 1.5rem;
  background: ${({ theme }) => theme.colors.bg.secondary};
  border-bottom: 1px solid ${({ theme }) => theme.colors.border.primary};
  display: flex;
  align-items: center;
  gap: 12px;
`;

const LogoSection = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
`;

const LogoImage = styled.img`
  width: 32px;
  height: 32px;
  border-radius: 6px;
  image-rendering: pixelated;
  image-rendering: crisp-edges;
`;

const Title = styled.h1`
  font-size: ${({ theme }) => theme.typography.sizes.xl};
  margin: 0;
  white-space: nowrap;
`;

const QuoteBlock = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
`;

const QuoteText = styled.span<{ $color: string }>`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ $color }) => $color};
  font-weight: 500;
  line-height: 1.4;
`;

const Spacer = styled.div`
  flex: 1;
  min-width: 0;
`;

const ToolbarSection = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
`;

const ToolbarButton = styled.button<{ $highlight?: boolean; $pulse?: boolean }>`
  padding: 6px 10px;
  background: ${({ theme, $highlight }) =>
        $highlight ? theme.colors.accent.primary : theme.colors.bg.tertiary};
  border: 1px solid ${({ theme, $highlight }) =>
        $highlight ? theme.colors.accent.primary : theme.colors.border.primary};
  border-radius: 6px;
  cursor: pointer;
  color: ${({ theme, $highlight }) =>
        $highlight ? '#fff' : theme.colors.text.primary};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  display: flex;
  align-items: center;
  gap: 4px;
  font-weight: 600;
  animation: ${({ $pulse }) => ($pulse ? 'pulse 2s infinite' : 'none')};

  &:hover {
    opacity: 0.85;
  }
`;

// ==================== Component ====================

interface AppHeaderProps {
    onShowSettings: () => void;
    onShowData: () => void;
}

export function AppHeader({ onShowSettings, onShowData }: AppHeaderProps) {
    const theme = useTheme();

    const themeMode = useUIStore((s) => s.theme);
    const setTheme = useUIStore((s) => s.setTheme);
    const [showHintCard, setShowHintCard] = useState(false);
    const { t } = useTranslation();

    const cycleTheme = () => {
        if (themeMode === 'light') setTheme('dark');
        else if (themeMode === 'dark') setTheme('system');
        else setTheme('light');
    };

    const getThemeIcon = () => {
        if (themeMode === 'light') return '☀️';
        if (themeMode === 'dark') return '🌙';
        return '🖥️';
    };

    const getThemeLabel = () => {
        if (themeMode === 'light') return t('mode.light');
        if (themeMode === 'dark') return t('mode.dark');
        return t('mode.system');
    };

    return (
        <HeaderContainer>
            <LogoSection>
                <LogoImage src="/logo.png" alt="Logo" />
                <Title>🎯 {t('app.title')}</Title>
            </LogoSection>

            <QuoteBlock>
                <QuoteText $color={theme.colors.accent.blue || '#3b82f6'}>
                    {t('app.quote1')}
                </QuoteText>
                <QuoteText $color={theme.colors.accent.gold || '#f59e0b'}>
                    {t('app.quote2')}
                </QuoteText>
            </QuoteBlock>

            <Spacer />

            <ToolbarSection>
                <Suspense fallback={null}>
                    <StatusIndicator compact />
                </Suspense>

                <ToolbarButton
                    onClick={cycleTheme}
                    title={t('settings.theme_tooltip', { mode: getThemeLabel() })}
                >
                    {getThemeIcon()}
                </ToolbarButton>

                <ToolbarButton
                    onClick={onShowSettings}
                    title={t('settings.appearance')}
                >
                    ⚙️
                </ToolbarButton>

                <ToolbarButton
                    onClick={() => setShowHintCard(!showHintCard)}
                    title="Claude Code Commands"
                    $highlight={showHintCard}
                >
                    🤖
                </ToolbarButton>

                {showHintCard && (
                    <ClaudeCodeHintCard onClose={() => setShowHintCard(false)} />
                )}

                <ToolbarButton
                    onClick={onShowData}
                    title={t('settings.data')}
                >
                    💾
                </ToolbarButton>
            </ToolbarSection>
        </HeaderContainer>
    );
}
