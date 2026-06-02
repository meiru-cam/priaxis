// tests/features/setup.ts — Shared mocks for feature tests
import { vi } from 'vitest';

vi.mock('../../src/services/world-engine-service', () => ({
  evaluateEpochTransition: vi.fn().mockResolvedValue(undefined),
  createMilestoneEvent: vi.fn(),
  generateRewardNarrative: vi.fn().mockResolvedValue(null),
}));

vi.mock('../../src/stores/planner-store', () => ({
  usePlannerStore: {
    getState: () => ({
      addEvent: vi.fn(),
      recordDeadlinePostpone: vi.fn(),
    }),
  },
}));

vi.mock('../../src/stores/ui-store', () => ({
  useUIStore: {
    getState: () => ({ language: 'en' }),
  },
}));
