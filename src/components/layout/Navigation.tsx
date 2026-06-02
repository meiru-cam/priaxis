/**
 * Navigation - Tab bar with drag-and-drop reordering + keyboard shortcuts
 *
 * Extracted from App.tsx.
 */

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import { useUIStore, useVisibleTabs } from '../../stores';
import { useTranslation } from '../../lib/i18n/useTranslation';
import type { TranslationKey } from '../../lib/i18n/translations';
import { navTabsConfig } from '../../lib/tab-preloader';

// ==================== Styled Components ====================

const NavContainer = styled.nav`
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 16px 0;
  background: ${({ theme }) => theme.colors.bg.secondary};
  border-right: 1px solid ${({ theme }) => theme.colors.border.primary};
  width: 56px;
  flex-shrink: 0;
  position: sticky;
  top: 0;
  align-self: flex-start;
  max-height: 100vh;
  overflow-y: auto;
  overflow-x: hidden;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: thin;
  scrollbar-color: ${({ theme }) => theme.colors.border.primary} transparent;

  &::-webkit-scrollbar {
    width: 4px;
  }
  &::-webkit-scrollbar-thumb {
    border-radius: 2px;
    background: ${({ theme }) => theme.colors.border.primary};
  }
`;

// File-folder-tab look: each tab is a vertical stub with an icon on top
// and rotated text below. The active tab is translated right + lifted with
// a soft shadow so it reads as "pulled out" of the binder.
const NavTab = styled.button<{ $active: boolean; $dragOver?: boolean; $verticalLang: 'cjk' | 'latin' }>`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  gap: 8px;
  width: 52px;
  box-sizing: border-box;
  padding: 12px 2px;
  min-height: 110px;
  border: none;
  border-radius: 0 8px 8px 0;
  background: ${({ theme, $active }) =>
        $active ? theme.colors.accent.purple : theme.colors.bg.tertiary};
  color: ${({ theme, $active }) =>
        $active ? '#fff' : theme.colors.text.secondary};
  cursor: pointer;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-weight: ${({ $active }) => ($active ? 600 : 400)};
  white-space: nowrap;
  transition: transform 0.2s ease, box-shadow 0.2s ease, background 0.2s;
  opacity: ${({ $dragOver }) => ($dragOver ? 0.7 : 1)};
  transform: ${({ $active, $dragOver }) => {
        if ($dragOver) return 'translateX(3px) scale(1.01)';
        return $active ? 'translateX(3px)' : 'translateX(0)';
    }};
  box-shadow: ${({ $active, theme }) =>
        $active ? `2px 2px 8px ${theme.colors.border.primary}` : 'none'};
  user-select: none;
  z-index: ${({ $active }) => ($active ? 2 : 1)};
  position: relative;

  &:hover {
    background: ${({ theme, $active }) =>
        $active ? theme.colors.accent.purple : theme.colors.bg.primary};
    transform: ${({ $active }) =>
        $active ? 'translateX(3px)' : 'translateX(2px)'};
  }

  .nav-icon {
    font-size: ${({ theme }) => theme.typography.sizes.lg};
    line-height: 1;
  }

  .nav-label {
    writing-mode: vertical-rl;
    text-orientation: mixed;
    letter-spacing: 0;
    /* Latin scripts (en) read more naturally bottom-to-top with the head
       tilted left, so we flip 180°. CJK scripts (zh) are designed to be
       read top-to-bottom upright in vertical-rl, so no flip. */
    transform: ${({ $verticalLang }) =>
        $verticalLang === 'cjk' ? 'none' : 'rotate(180deg)'};
  }
`;

// ==================== Component ====================

interface NavigationProps {
    onTabHover?: (tabId: string) => void;
}

export function Navigation({ onTabHover }: NavigationProps) {
    const location = useLocation();
    const navigate = useNavigate();
    const { t, language } = useTranslation();
    const verticalLang: 'cjk' | 'latin' = language === 'zh' ? 'cjk' : 'latin';
    const visibleTabs = useVisibleTabs();
    const tabOrder = useUIStore((s) => s.tabOrder);
    const setTabOrder = useUIStore((s) => s.setTabOrder);

    const [, setDraggedTab] = useState<string | null>(null);
    const [dragOverTab, setDragOverTab] = useState<string | null>(null);
    const dragSourceRef = useRef<string | null>(null);

    // Tab display order
    const orderedTabs = useMemo(() => {
        const configuredTabs = Object.keys(navTabsConfig);
        const visibleConfiguredTabs = configuredTabs.filter((tabId) =>
            visibleTabs.includes(tabId)
        );

        return tabOrder.length > 0
            ? [
                ...tabOrder.filter((tabId) => visibleConfiguredTabs.includes(tabId)),
                ...visibleConfiguredTabs.filter((tabId) => !tabOrder.includes(tabId)),
            ]
            : visibleConfiguredTabs;
    }, [visibleTabs, tabOrder]);

    const currentPath = location.pathname.replace('/', '') || 'daily';

    // Drag-and-Drop handlers
    const handleDragStart = useCallback(
        (e: React.DragEvent<HTMLButtonElement>, tabId: string) => {
            dragSourceRef.current = tabId;
            setDraggedTab(tabId);
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', tabId);
            if (e.currentTarget) {
                e.currentTarget.style.opacity = '0.5';
            }
        },
        []
    );

    const handleDragEnd = useCallback(() => {
        setDraggedTab(null);
        setDragOverTab(null);
        dragSourceRef.current = null;
        document.querySelectorAll('[data-tab-id]').forEach((el) => {
            (el as HTMLElement).style.opacity = '1';
        });
    }, []);

    const handleDragOver = useCallback(
        (e: React.DragEvent<HTMLButtonElement>, tabId: string) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            setDragOverTab(tabId);
        },
        []
    );

    const handleDragLeave = useCallback(() => {
        setDragOverTab(null);
    }, []);

    const handleDrop = useCallback(
        (e: React.DragEvent<HTMLButtonElement>, targetTabId: string) => {
            e.preventDefault();
            setDragOverTab(null);

            const sourceTabId = dragSourceRef.current;
            if (!sourceTabId || sourceTabId === targetTabId) return;

            const currentOrder = [...orderedTabs];
            const sourceIndex = currentOrder.indexOf(sourceTabId);
            const targetIndex = currentOrder.indexOf(targetTabId);

            if (sourceIndex === -1 || targetIndex === -1) return;

            currentOrder.splice(sourceIndex, 1);
            currentOrder.splice(targetIndex, 0, sourceTabId);

            setTabOrder(currentOrder);
        },
        [orderedTabs, setTabOrder]
    );

    // Keyboard shortcut: Cmd/Ctrl + number to switch tabs
    useEffect(() => {
        const handleTabShortcut = (e: KeyboardEvent) => {
            if (!e.metaKey && !e.ctrlKey) return;
            const num = parseInt(e.key, 10);
            if (isNaN(num) || num < 1 || num > 9) return;

            const tabIndex = num - 1;
            if (tabIndex >= orderedTabs.length) return;

            e.preventDefault();
            const targetTab = orderedTabs[tabIndex];
            navigate(`/${targetTab}`);
        };

        window.addEventListener('keydown', handleTabShortcut);
        return () => window.removeEventListener('keydown', handleTabShortcut);
    }, [orderedTabs, navigate]);

    return (
        <NavContainer>
            {orderedTabs.map((tabId, index) => {
                const config = navTabsConfig[tabId];
                if (!config) return null;
                const isActive = currentPath === tabId;
                const label = t(`nav.${tabId.replace(/-/g, '_')}` as TranslationKey);

                return (
                    <NavTab
                        key={tabId}
                        data-tab-id={tabId}
                        $active={isActive}
                        $dragOver={dragOverTab === tabId}
                        $verticalLang={verticalLang}
                        onClick={() => navigate(`/${tabId}`)}
                        onMouseEnter={() => onTabHover?.(tabId)}
                        draggable
                        onDragStart={(e) => handleDragStart(e, tabId)}
                        onDragEnd={handleDragEnd}
                        onDragOver={(e) => handleDragOver(e, tabId)}
                        onDragLeave={handleDragLeave}
                        onDrop={(e) => handleDrop(e, tabId)}
                        title={`${label} (⌘${index + 1})`}
                    >
                        <span className="nav-icon">{config.icon}</span>
                        <span className="nav-label">{label}</span>
                    </NavTab>
                );
            })}
        </NavContainer>
    );
}
