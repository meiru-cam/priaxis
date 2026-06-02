import '@testing-library/jest-dom/vitest';
import { afterEach, beforeAll, beforeEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import { useUIStore } from '../stores/ui-store';
import { useGameStore } from '../stores/game-store';

// Snapshot initial store state at first import. Tests rendering components
// that consume Zustand stores would otherwise leak state across files.
const uiInitial = useUIStore.getState();
const gameInitial = useGameStore.getState();

beforeAll(() => {
  // Force English so tests can assert on English literals (default is 'zh').
  useUIStore.setState({ language: 'en' });
});

beforeEach(() => {
  useUIStore.setState({ ...uiInitial, language: 'en' });
  useGameStore.setState(gameInitial);
});

afterEach(() => {
  cleanup();
});
