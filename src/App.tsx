/**
 * App - Application shell
 *
 * Domain logic and UI components have been extracted to:
 * - components/layout/AppHeader.tsx   — header + toolbar
 * - components/layout/AppFooter.tsx   — footer
 * - components/layout/Navigation.tsx  — tab bar + drag-drop
 * - hooks/useReminderNotifications.ts — habit/recurring reminders
 * - lib/tab-preloader.ts             — lazy imports + preloading
 */

import { Suspense, useEffect, useCallback, lazy, useState } from 'react';
import { ThemeProvider } from 'styled-components';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { GlobalStyles } from './styles';
import { themes } from './styles/theme';
import { useGameStore, useUIStore, useEffectiveTheme } from './stores';
import { monitorEngine } from './services/monitor-engine';
import { systemMonitor } from './services/system-monitor';
import { startStateExporter, stopStateExporter } from './services/state-exporter';

import { AppHeader } from './components/layout/AppHeader';
import { AppFooter } from './components/layout/AppFooter';
import { Navigation } from './components/layout/Navigation';
import { useReminderNotifications } from './hooks/useReminderNotifications';
import { useBridgeSync } from './hooks/useBridgeSync';
import { useBridgePatchListener } from './hooks/useBridgePatchListener';
import { useReviewDraftListener } from './hooks/useReviewDraftListener';
import {
  DailyPage, SeasonPage, QuestPage, ForecastPage,
  RewardBoardPage,
  PomodoroWidget, SettingsModal, DataManagementModal,
  preloadTabModule, TAB_MODULE_PRELOADERS,
} from './lib/tab-preloader';
import { ReflectionPage } from './features/reflection';
import { DailySuccessModal } from './features/daily/components/DailySuccessModal';
import { WeeklyReviewModal } from './features/weekly/components/WeeklyReviewModal';
import { useTranslation } from './lib/i18n/useTranslation';
import { registerServiceWorker, requestNotificationPermission } from './lib/notification-service';

const TaskModalReviewWorkbench = lazy(() =>
  import('./features/daily/components/TaskModalReviewWorkbench').then((m) => ({ default: m.TaskModalReviewWorkbench }))
);

// ==================== Suspense Fallback ====================

function SuspenseFallback() {
  const { t } = useTranslation();
  return <div style={{ padding: '2rem', textAlign: 'center' }}>{t('app.loading')}</div>;
}

// ==================== AppContent ====================

function AppContent() {
  const location = useLocation();
  const effectiveTheme = useEffectiveTheme();
  const lightVariant = useUIStore((s) => s.lightThemeVariant);
  const darkVariant = useUIStore((s) => s.darkThemeVariant);
  const fontSize = useUIStore((s) => s.fontSize);
  const theme = effectiveTheme === 'dark'
    ? (themes.dark[darkVariant] || themes.dark.solarized)
    : (themes.light[lightVariant] || themes.light.solarized);

  const checkDailyReset = useGameStore((s) => s.checkDailyReset);

  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showDataModal, setShowDataModal] = useState(false);
  const [showDailyReviewDraftModal, setShowDailyReviewDraftModal] = useState(false);
  const [dailyReviewDraftId, setDailyReviewDraftId] = useState<string | undefined>();
  const [showWeeklyReviewDraftModal, setShowWeeklyReviewDraftModal] = useState(false);
  const [weeklyReviewDraftId, setWeeklyReviewDraftId] = useState<string | undefined>();

  // Use `zoom` on the root so the entire layout (containers, padding, fixed
  // pixel widths) scales together with text. Setting only `font-size` on <html>
  // grows text inside fixed-pixel containers and causes overlap.
  useEffect(() => {
    const zoomScale: Record<string, number> = { small: 0.9, normal: 1, large: 1.15 };
    // zoom is widely supported (Chrome, Edge, Safari 16.4+, Firefox 126+).
    (document.documentElement.style as CSSStyleDeclaration & { zoom?: string }).zoom = String(zoomScale[fontSize] || 1);
  }, [fontSize]);

  // Extracted hooks
  useReminderNotifications();
  useBridgeSync();
  useBridgePatchListener();
  // After the Weekly → Reflection merge (T17) the App-level modal trigger only
  // handles `daily` draft notifications. Weekly drafts will be surfaced inside
  // the Reflection feature in a follow-up; the SSE listener still acknowledges
  // them so the bridge keeps a clean draft queue.
  // Stable callback identity prevents useReviewDraftListener from tearing down +
  // reopening its SSE EventSource on every App render. Render churn could open
  // enough overlapping SSE connections to saturate Chrome's 6-conn-per-origin
  // HTTP/1.1 limit and block other bridge fetches (e.g. /affirmation/daily).
  const handleDraftReady = useCallback((notification: { draftId: string; type: 'daily' | 'weekly'; date: string }) => {
    if (notification.type === 'daily') {
      setDailyReviewDraftId(notification.draftId);
      setShowDailyReviewDraftModal(true);
    } else if (notification.type === 'weekly') {
      setWeeklyReviewDraftId(notification.draftId);
      setShowWeeklyReviewDraftModal(true);
    }
  }, []);
  const { pendingDraft: _pendingDraft } = useReviewDraftListener(handleDraftReady);

  // Sync theme with HTML data-theme attribute
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', effectiveTheme);
    document.documentElement.style.colorScheme = effectiveTheme;
  }, [effectiveTheme]);

  // Check for daily reset on mount
  useEffect(() => {
    checkDailyReset();
  }, [checkDailyReset]);

  // Keep recurring generation/reset in sync even when app stays open across midnight.
  useEffect(() => {
    const now = new Date();
    const nextMidnight = new Date(now);
    nextMidnight.setHours(24, 0, 0, 0);
    const initialDelay = Math.max(1000, nextMidnight.getTime() - now.getTime());

    let intervalId: number | null = null;
    const timeoutId = window.setTimeout(() => {
      checkDailyReset();
      intervalId = window.setInterval(() => {
        checkDailyReset();
      }, 24 * 60 * 60 * 1000);
    }, initialDelay);

    return () => {
      window.clearTimeout(timeoutId);
      if (intervalId !== null) {
        window.clearInterval(intervalId);
      }
    };
  }, [checkDailyReset]);

  // Preload tab modules when browser is idle
  useEffect(() => {
    const highFrequencyTabs = ['daily', 'season'];
    const allTabs = Object.keys(TAB_MODULE_PRELOADERS);
    const remainingTabs = allTabs.filter((tabId) => !highFrequencyTabs.includes(tabId));

    const runHighFrequencyPreload = () => {
      highFrequencyTabs.forEach(preloadTabModule);
    };
    const runRemainingPreload = () => {
      remainingTabs.forEach(preloadTabModule);
    };

    const idleApi = window as Window & {
      requestIdleCallback?: (callback: IdleRequestCallback, options?: IdleRequestOptions) => number;
      cancelIdleCallback?: (handle: number) => void;
    };

    if (idleApi.requestIdleCallback) {
      const highHandle = idleApi.requestIdleCallback(runHighFrequencyPreload, { timeout: 1000 });
      const remainingHandle = idleApi.requestIdleCallback(runRemainingPreload, { timeout: 3500 });
      return () => {
        idleApi.cancelIdleCallback?.(highHandle);
        idleApi.cancelIdleCallback?.(remainingHandle);
      };
    }

    const highTimer = window.setTimeout(runHighFrequencyPreload, 600);
    const remainingTimer = window.setTimeout(runRemainingPreload, 1800);
    return () => {
      window.clearTimeout(highTimer);
      window.clearTimeout(remainingTimer);
    };
  }, []);

  return (
    <ThemeProvider theme={theme}>
      <GlobalStyles $fontSize={fontSize} />
      <div className="app">
        <AppHeader
          onShowSettings={() => setShowSettingsModal(true)}
          onShowData={() => setShowDataModal(true)}
        />

        <div style={{ display: 'flex', alignItems: 'flex-start' }}>
          <Navigation onTabHover={preloadTabModule} />

          <main style={{ padding: '2rem', flex: 1, minWidth: 0 }}>
            <Suspense fallback={<SuspenseFallback />}>
              {(() => {
                const params = new URLSearchParams(location.search);
                const isSeasonGraphView = location.pathname === '/season' && params.get('view') === 'graph';
                const useCompactScale = !isSeasonGraphView;

                return (
                  <div
                    style={useCompactScale
                      ? {
                        transform: 'scale(0.92)',
                        transformOrigin: 'top center',
                        width: '100%',
                        margin: '0 auto',
                      }
                      : undefined}
                  >
                    <Routes>
                      <Route path="/" element={<Navigate to="/daily" replace />} />
                      <Route path="/daily" element={<DailyPage />} />
                      <Route path="/quest" element={<QuestPage />} />
                      <Route path="/season" element={<SeasonPage />} />
                      <Route path="/weekly" element={<Navigate to="/reflection?period=week" replace />} />
                      <Route path="/forecast" element={<ForecastPage />} />
                      <Route path="/command-center" element={<Navigate to="/season?view=timeline" replace />} />
                      <Route path="/rewards" element={<RewardBoardPage />} />
                      <Route path="/reflection" element={<ReflectionPage />} />
                      <Route path="/preview/task-modal" element={<TaskModalReviewWorkbench />} />
                      <Route path="/kg" element={<Navigate to="/forecast" replace />} />
                      <Route path="*" element={<Navigate to="/daily" replace />} />
                    </Routes>
                  </div>
                );
              })()}
            </Suspense>
          </main>
        </div>

        <AppFooter />

        {/* Floating Pomodoro Widget */}
        <Suspense fallback={null}>
          <PomodoroWidget />
        </Suspense>

        {/* Settings Modal */}
        <Suspense fallback={null}>
          <SettingsModal isOpen={showSettingsModal} onClose={() => setShowSettingsModal(false)} />
        </Suspense>

        {/* Data Management Modal */}
        <Suspense fallback={null}>
          <DataManagementModal isOpen={showDataModal} onClose={() => setShowDataModal(false)} />
        </Suspense>

        <DailySuccessModal
          isOpen={showDailyReviewDraftModal}
          onClose={() => {
            setShowDailyReviewDraftModal(false);
            setDailyReviewDraftId(undefined);
          }}
          draftId={dailyReviewDraftId}
        />

        <WeeklyReviewModal
          isOpen={showWeeklyReviewDraftModal}
          onClose={() => {
            setShowWeeklyReviewDraftModal(false);
            setWeeklyReviewDraftId(undefined);
          }}
          draftId={weeklyReviewDraftId}
        />

      </div>
    </ThemeProvider>
  );
}

// ==================== App Shell ====================

function App() {
  // Start long-running services once on app mount.
  useEffect(() => {
    registerServiceWorker();
    requestNotificationPermission();
    monitorEngine.start();
    systemMonitor.start();
    startStateExporter();

    return () => {
      systemMonitor.stop();
      monitorEngine.stop();
      stopStateExporter();
    };
  }, []);

  return (
    <BrowserRouter>
      <AppContent />
    </BrowserRouter>
  );
}

export default App;
