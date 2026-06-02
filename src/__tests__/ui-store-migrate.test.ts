import { describe, it, expect } from 'vitest';
import { uiStoreMigrate, CURRENT_UI_STORE_VERSION } from '../stores/ui-store';

describe('uiStoreMigrate', () => {
  it('strips "kg" from tabOrder when migrating from v0', () => {
    const persisted = {
      tabOrder: ['daily', 'quest', 'season', 'forecast', 'rewards', 'reflection', 'kg'],
      tabVisibility: { daily: true, kg: true, forecast: true },
    };
    const out = uiStoreMigrate(persisted, 0) as typeof persisted;
    expect(out.tabOrder).not.toContain('kg');
    expect(out.tabOrder).toEqual(['daily', 'quest', 'season', 'forecast', 'rewards', 'reflection']);
  });

  it('strips "kg" from tabVisibility when migrating from v0', () => {
    const persisted = {
      tabOrder: ['daily', 'kg'],
      tabVisibility: { daily: true, kg: false, forecast: true },
    };
    const out = uiStoreMigrate(persisted, 0) as typeof persisted;
    expect(Object.keys(out.tabVisibility)).not.toContain('kg');
    expect(out.tabVisibility).toEqual({ daily: true, forecast: true });
  });

  it('is a no-op when migrating from current version', () => {
    const persisted = {
      tabOrder: ['daily', 'forecast'],
      tabVisibility: { daily: true, forecast: true },
    };
    const out = uiStoreMigrate(persisted, CURRENT_UI_STORE_VERSION) as typeof persisted;
    expect(out).toEqual(persisted);
  });

  it('handles missing tabOrder / tabVisibility gracefully', () => {
    const persisted = { theme: 'dark' };
    const out = uiStoreMigrate(persisted, 0);
    expect(out).toEqual(persisted);
  });

  it('returns input unchanged when persisted has no kg', () => {
    const persisted = {
      tabOrder: ['daily', 'forecast'],
      tabVisibility: { daily: true, forecast: true },
    };
    const out = uiStoreMigrate(persisted, 0) as typeof persisted;
    expect(out).toEqual(persisted);
  });
});
