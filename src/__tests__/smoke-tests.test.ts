import { describe, it, expect } from 'vitest';
import {
  SMOKE_ROUTES,
  buildSmokeCheckPlan,
  buildFunctionalCheckPlan,
} from '../../scripts/harness/smoke-tests.ts';
import type {
  SmokeRoute,
  SmokeCheckEntry,
  FunctionalCheckEntry,
} from '../../scripts/harness/smoke-tests.ts';

describe('smoke-tests', () => {
  // ---------------------------------------------------------------------------
  // SMOKE_ROUTES
  // ---------------------------------------------------------------------------

  describe('SMOKE_ROUTES', () => {
    it('contains at least 3 routes', () => {
      expect(SMOKE_ROUTES.length).toBeGreaterThanOrEqual(3);
    });

    it('every route starts with /', () => {
      for (const route of SMOKE_ROUTES) {
        expect(route).toMatch(/^\//);
      }
    });

    it('includes /daily', () => {
      expect(SMOKE_ROUTES).toContain('/daily');
    });

    it('does not include /kg (merged into /forecast)', () => {
      expect(SMOKE_ROUTES).not.toContain('/kg');
    });

    it('includes /season', () => {
      expect(SMOKE_ROUTES).toContain('/season');
    });
  });

  // ---------------------------------------------------------------------------
  // buildSmokeCheckPlan
  // ---------------------------------------------------------------------------

  describe('buildSmokeCheckPlan', () => {
    it('returns one entry per SMOKE_ROUTES entry', () => {
      const plan = buildSmokeCheckPlan();
      expect(plan).toHaveLength(SMOKE_ROUTES.length);
    });

    it('each entry has the expected checks', () => {
      const plan = buildSmokeCheckPlan();
      for (const entry of plan) {
        expect(entry.checks).toEqual(['no-console-error', 'not-blank']);
      }
    });

    it('each entry route matches the corresponding SMOKE_ROUTES entry', () => {
      const plan = buildSmokeCheckPlan();
      for (let i = 0; i < SMOKE_ROUTES.length; i++) {
        expect(plan[i].route).toBe(SMOKE_ROUTES[i]);
      }
    });

    it('returns SmokeCheckEntry[] shape', () => {
      const plan: SmokeCheckEntry[] = buildSmokeCheckPlan();
      expect(Array.isArray(plan)).toBe(true);
      for (const entry of plan) {
        expect(typeof entry.route).toBe('string');
        expect(Array.isArray(entry.checks)).toBe(true);
      }
    });
  });

  // ---------------------------------------------------------------------------
  // buildFunctionalCheckPlan
  // ---------------------------------------------------------------------------

  describe('buildFunctionalCheckPlan', () => {
    it('returns one entry per provided route', () => {
      const routes = ['/daily', '/season'];
      const plan = buildFunctionalCheckPlan(routes);
      expect(plan).toHaveLength(2);
    });

    it('each entry has the expected selectors', () => {
      const plan: FunctionalCheckEntry[] = buildFunctionalCheckPlan(['/daily']);
      expect(plan[0].selectors).toEqual(['button', 'input', 'a[href^="/"]']);
    });

    it('maps routes correctly', () => {
      const routes = ['/daily', '/forecast', '/reflection'];
      const plan = buildFunctionalCheckPlan(routes);
      expect(plan.map((e) => e.route)).toEqual(routes);
    });

    it('returns empty array for empty input', () => {
      const plan = buildFunctionalCheckPlan([]);
      expect(plan).toEqual([]);
    });

    it('returns FunctionalCheckEntry[] shape', () => {
      const plan: FunctionalCheckEntry[] = buildFunctionalCheckPlan(['/season']);
      for (const entry of plan) {
        expect(typeof entry.route).toBe('string');
        expect(Array.isArray(entry.selectors)).toBe(true);
      }
    });
  });

  // ---------------------------------------------------------------------------
  // Type smoke — ensure exported types are assignable
  // ---------------------------------------------------------------------------

  describe('types', () => {
    it('SmokeRoute is a string type', () => {
      const route: SmokeRoute = '/daily';
      expect(typeof route).toBe('string');
    });
  });
});
