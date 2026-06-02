/**
 * Tab Preloader - Lazy imports, tab configuration, and preloading utilities
 *
 * Extracted from App.tsx to share between Navigation, AppContent, and App shell.
 */

import { lazy } from 'react';

// ==================== Feature Importers ====================

const importDailyFeature = () => import('../features/daily');
const importSeasonFeature = () => import('../features/season');
const importQuestFeature = () => import('../features/quest');
const importForecastFeature = () => import('../features/forecast');
const importPomodoroFeature = () => import('../features/pomodoro');
const importSettingsFeature = () => import('../features/settings');
const importReflectionFeature = () => import('../features/reflection');
const importRewardsFeature = () => import('../features/rewards');

// ==================== Lazy Components ====================

export const DailyPage = lazy(() => importDailyFeature().then((m) => ({ default: m.DailyPage })));
export const SeasonPage = lazy(() => importSeasonFeature().then((m) => ({ default: m.SeasonPage })));
export const QuestPage = lazy(() => importQuestFeature().then((m) => ({ default: m.QuestPage })));
export const ForecastPage = lazy(() => importForecastFeature().then((m) => ({ default: m.ForecastPage })));
export const PomodoroWidget = lazy(() => importPomodoroFeature().then((m) => ({ default: m.PomodoroWidget })));
export const SettingsModal = lazy(() => importSettingsFeature().then((m) => ({ default: m.SettingsModal })));
export const DataManagementModal = lazy(() => importSettingsFeature().then((m) => ({ default: m.DataManagementModal })));
export const RewardBoardPage = lazy(() => importRewardsFeature().then((m) => ({ default: m.RewardBoardPage })));

// ==================== Navigation Tab Config ====================

/** Labels will be translated in the Navigation component via useTranslation() */
export const navTabsConfig: Record<string, { icon: string }> = {
    daily: { icon: '\u{1F4AB}' },
    season: { icon: '\u{1F4DC}' },
    quest: { icon: '\u{2694}' },
    forecast: { icon: '\u{1F52E}' },
    rewards: { icon: '\u{1F381}' },
    reflection: { icon: '\u{1F4CA}' },
};

// ==================== Module Preloading ====================

export const TAB_MODULE_PRELOADERS: Record<string, () => Promise<unknown>> = {
    daily: importDailyFeature,
    season: importSeasonFeature,
    quest: importQuestFeature,
    forecast: importForecastFeature,
    rewards: importRewardsFeature,
    reflection: importReflectionFeature,
};

const preloadedTabModules = new Set<string>();

export function preloadTabModule(tabId: string) {
    if (preloadedTabModules.has(tabId)) return;
    const preloader = TAB_MODULE_PRELOADERS[tabId];
    if (preloader) {
        preloadedTabModules.add(tabId);
        preloader().catch(() => undefined);
    }
}
