/**
 * UI Store - UI state management
 */

import React from 'react';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { AIIntent } from '../types/ai';
import type { ReflectionSwitcherPeriod } from '../types/reflection';
import { createStorageAdapter } from '../lib/storage';

type ThemeMode = 'light' | 'dark' | 'system';
type LightThemeVariant = 'solarized';
type DarkThemeVariant = 'solarized' | 'tomorrow' | 'vscode';
export type TaskViewMode = 'list' | 'matrix' | 'effort';
export type Language = 'zh' | 'en';
export type FontSize = 'small' | 'normal' | 'large';

interface UIState {
  // Theme
  theme: ThemeMode;
  lightThemeVariant: LightThemeVariant;
  darkThemeVariant: DarkThemeVariant;
  language: Language;
  fontSize: FontSize;

  // Navigation
  activeTab: string;
  previousTab: string | null;

  // Player info
  playerInfoExpanded: boolean;

  // Task view
  taskViewMode: TaskViewMode;

  // Tab configuration
  tabVisibility: Record<string, boolean>;
  tabOrder: string[];

  // Modal state
  openModals: string[];

  // Sidebar
  sidebarCollapsed: boolean;

  // Notifications
  notificationsEnabled: boolean;

  // Cross-surface AI intent
  aiIntent: AIIntent | null;

  // Reflection page — last viewed period
  lastReflectionPeriod: ReflectionSwitcherPeriod;
}

interface UIActions {
  // Theme
  setTheme: (theme: ThemeMode) => void;
  setLightThemeVariant: (variant: LightThemeVariant) => void;
  setDarkThemeVariant: (variant: DarkThemeVariant) => void;
  toggleTheme: () => void;
  setLanguage: (lang: Language) => void;
  setFontSize: (size: FontSize) => void;

  // Navigation
  setActiveTab: (tab: string) => void;

  // Player info
  setPlayerInfoExpanded: (expanded: boolean) => void;
  togglePlayerInfo: () => void;

  // Task view
  setTaskViewMode: (mode: TaskViewMode) => void;
  toggleTaskViewMode: () => void;

  // Tab configuration
  setTabVisibility: (tab: string, visible: boolean) => void;
  setTabOrder: (order: string[]) => void;

  // Modals
  openModal: (modalId: string) => void;
  closeModal: (modalId?: string) => void;
  closeAllModals: () => void;
  isModalOpen: (modalId: string) => boolean;

  // Sidebar
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleSidebar: () => void;

  // Notifications
  setNotificationsEnabled: (enabled: boolean) => void;

  // AI intent
  setAIIntent: (intent: UIState['aiIntent']) => void;
  consumeAIIntent: () => UIState['aiIntent'];

  // Reflection page — last viewed period
  setLastReflectionPeriod: (p: ReflectionSwitcherPeriod) => void;
}

type UIStore = UIState & UIActions;

// Default tab configuration — must include ALL current navTabsConfig keys
const DEFAULT_TAB_VISIBILITY: Record<string, boolean> = {
  daily: true,
  quest: true,
  season: true,
  forecast: true,
  rewards: true,
  reflection: true,
};

const DEFAULT_TAB_ORDER = [
  'daily',
  'quest',
  'season',
  'forecast',
  'rewards',
  'reflection',
];

const initialState: UIState = {
  theme: 'system',
  lightThemeVariant: 'solarized',
  darkThemeVariant: 'solarized',
  language: 'zh',
  fontSize: 'normal',
  activeTab: 'daily',
  previousTab: null,
  playerInfoExpanded: true,
  taskViewMode: 'matrix',
  tabVisibility: DEFAULT_TAB_VISIBILITY,
  tabOrder: DEFAULT_TAB_ORDER,
  openModals: [],
  sidebarCollapsed: false,
  notificationsEnabled: true,
  aiIntent: null,
  lastReflectionPeriod: 'week',
};

export const CURRENT_UI_STORE_VERSION = 1;

export function uiStoreMigrate(persisted: unknown, version: number): unknown {
  if (!persisted || typeof persisted !== 'object') return persisted;
  let next = persisted as Record<string, unknown>;
  if (version < 1) {
    if (Array.isArray(next.tabOrder)) {
      next = { ...next, tabOrder: (next.tabOrder as string[]).filter((t) => t !== 'kg') };
    }
    if (next.tabVisibility && typeof next.tabVisibility === 'object') {
      const tv = { ...(next.tabVisibility as Record<string, boolean>) };
      delete tv.kg;
      next = { ...next, tabVisibility: tv };
    }
  }
  return next;
}

export const useUIStore = create<UIStore>()(
  persist(
    (set, get) => ({
      ...initialState,

      // Theme
      setTheme: (theme) => set({ theme }),
      setLightThemeVariant: (variant) => set({ lightThemeVariant: variant }),
      setDarkThemeVariant: (variant) => set({ darkThemeVariant: variant }),
      setLanguage: (lang) => set({ language: lang }),
      setFontSize: (size) => set({ fontSize: size }),

      toggleTheme: () => {
        const current = get().theme;
        const next = current === 'light' ? 'dark' : current === 'dark' ? 'system' : 'light';
        set({ theme: next });
      },

      // Navigation
      setActiveTab: (tab) => {
        const current = get().activeTab;
        if (current !== tab) {
          set({
            activeTab: tab,
            previousTab: current,
          });
        }
      },

      // Player info
      setPlayerInfoExpanded: (expanded) => set({ playerInfoExpanded: expanded }),

      togglePlayerInfo: () => {
        set((state) => ({ playerInfoExpanded: !state.playerInfoExpanded }));
      },

      // Task view
      setTaskViewMode: (mode) => set({ taskViewMode: mode }),

      toggleTaskViewMode: () => {
        set((state) => ({
          taskViewMode: state.taskViewMode === 'list' ? 'matrix' : 'list',
        }));
      },

      // Tab configuration
      setTabVisibility: (tab, visible) => {
        set((state) => ({
          tabVisibility: { ...state.tabVisibility, [tab]: visible },
        }));
      },

      setTabOrder: (order) => set({ tabOrder: order }),

      // Modals
      openModal: (modalId) => {
        set((state) => {
          if (state.openModals.includes(modalId)) {
            return state;
          }
          return { openModals: [...state.openModals, modalId] };
        });
      },

      closeModal: (modalId) => {
        set((state) => {
          if (modalId) {
            return { openModals: state.openModals.filter((id) => id !== modalId) };
          }
          // Close topmost modal
          return { openModals: state.openModals.slice(0, -1) };
        });
      },

      closeAllModals: () => set({ openModals: [] }),

      isModalOpen: (modalId) => get().openModals.includes(modalId),

      // Sidebar
      setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),

      toggleSidebar: () => {
        set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed }));
      },

      // Notifications
      setNotificationsEnabled: (enabled) => set({ notificationsEnabled: enabled }),

      // AI intent
      setAIIntent: (intent) => set({ aiIntent: intent }),
      consumeAIIntent: () => {
        const intent = get().aiIntent;
        set({ aiIntent: null });
        return intent;
      },

      // Reflection page — last viewed period
      setLastReflectionPeriod: (p) => set({ lastReflectionPeriod: p }),
    }),
    {
      name: 'priaxis:ui',
      version: CURRENT_UI_STORE_VERSION,
      migrate: uiStoreMigrate,
      storage: createJSONStorage(() => createStorageAdapter()),
      partialize: (state) => ({
        theme: state.theme,
        lightThemeVariant: state.lightThemeVariant,
        darkThemeVariant: state.darkThemeVariant,
        activeTab: state.activeTab,
        playerInfoExpanded: state.playerInfoExpanded,
        taskViewMode: state.taskViewMode,
        tabVisibility: state.tabVisibility,
        tabOrder: state.tabOrder,
        sidebarCollapsed: state.sidebarCollapsed,
        notificationsEnabled: state.notificationsEnabled,
        language: state.language,
        fontSize: state.fontSize,
        lastReflectionPeriod: state.lastReflectionPeriod,
      }),
      // Ensure new tabs added in code updates appear in persisted state
      merge: (persisted, current) => {
        const merged = { ...current, ...(persisted as Partial<UIStore>) };
        // Add any tabs from defaults that are missing in persisted tabVisibility
        for (const [tab, visible] of Object.entries(DEFAULT_TAB_VISIBILITY)) {
          if (merged.tabVisibility[tab] === undefined) {
            merged.tabVisibility = { ...merged.tabVisibility, [tab]: visible };
          }
        }
        // Add missing tabs to tabOrder
        for (const tab of DEFAULT_TAB_ORDER) {
          if (!merged.tabOrder.includes(tab)) {
            merged.tabOrder = [...merged.tabOrder, tab];
          }
        }
        return merged;
      },
    }
  )
);

// Get system theme preference synchronously
const getSystemTheme = (): 'light' | 'dark' => {
  if (typeof window !== 'undefined') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
};

// Compute effective theme directly (no hooks, for use outside React)
export const getEffectiveTheme = (): 'light' | 'dark' => {
  const theme = useUIStore.getState().theme;
  if (theme === 'system') {
    return getSystemTheme();
  }
  return theme;
};

// Utility hook for effective theme with system preference listener
export const useEffectiveTheme = (): 'light' | 'dark' => {
  const theme = useUIStore((s) => s.theme);
  const [systemTheme, setSystemTheme] = React.useState<'light' | 'dark'>(getSystemTheme);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const handleChange = (e: MediaQueryListEvent) => {
      setSystemTheme(e.matches ? 'dark' : 'light');
    };

    // Set initial value
    setSystemTheme(mediaQuery.matches ? 'dark' : 'light');

    mediaQuery.addEventListener('change', handleChange);

    return () => {
      mediaQuery.removeEventListener('change', handleChange);
    };
  }, []);

  // Return explicit theme if set, otherwise use system theme
  if (theme === 'system') {
    return systemTheme;
  }

  return theme;
};

// Utility hook for visible tabs
// Merges persisted tabOrder with all configured tabs so new tabs always appear
export const useVisibleTabs = () => {
  const tabVisibility = useUIStore((s) => s.tabVisibility);
  const tabOrder = useUIStore((s) => s.tabOrder);

  // All tabs that should exist (from navTabsConfig defaults)
  const allConfiguredTabs = Object.keys(DEFAULT_TAB_VISIBILITY);

  // Merge: persisted order first, then append any new tabs not yet in user's order
  const mergedOrder = [
    ...tabOrder.filter((tab) => allConfiguredTabs.includes(tab)),
    ...allConfiguredTabs.filter((tab) => !tabOrder.includes(tab)),
  ];

  // Filter by visibility (default to true for tabs not in persisted visibility)
  return mergedOrder.filter((tab) => tabVisibility[tab] ?? true);
};
