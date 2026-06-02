import { describe, it, expect, beforeEach } from 'vitest';
import { useUIStore } from '../stores/ui-store';

const initial = useUIStore.getState();

describe('ui-store lastReflectionPeriod', () => {
  beforeEach(() => useUIStore.setState(initial));

  it('defaults to "week"', () => {
    expect(useUIStore.getState().lastReflectionPeriod).toBe('week');
  });

  it('setLastReflectionPeriod updates state', () => {
    useUIStore.getState().setLastReflectionPeriod('month');
    expect(useUIStore.getState().lastReflectionPeriod).toBe('month');
  });
});
