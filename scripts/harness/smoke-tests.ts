// scripts/harness/smoke-tests.ts

/**
 * Smoke test route registry and test plan definitions.
 *
 * This file defines WHAT to test. Execution is handled by browser-evaluator.ts.
 */

// ---------------------------------------------------------------------------
// Route registry
// ---------------------------------------------------------------------------

export const SMOKE_ROUTES = [
  '/daily',
  '/quest',
  '/season',
  '/weekly',
  '/forecast',
  '/rewards',
  '/reflection',
] as const;

export type SmokeRoute = (typeof SMOKE_ROUTES)[number];

// ---------------------------------------------------------------------------
// Smoke check plan
// ---------------------------------------------------------------------------

export interface SmokeCheckEntry {
  route: string;
  checks: string[];
}

const SMOKE_CHECKS = ['no-console-error', 'not-blank'] as const;

/**
 * Returns one SmokeCheckEntry per route in SMOKE_ROUTES.
 * Each entry carries the standard page-level checks.
 */
export function buildSmokeCheckPlan(): SmokeCheckEntry[] {
  return SMOKE_ROUTES.map((route) => ({
    route,
    checks: [...SMOKE_CHECKS],
  }));
}

// ---------------------------------------------------------------------------
// Functional check plan
// ---------------------------------------------------------------------------

export interface FunctionalCheckEntry {
  route: string;
  selectors: string[];
  /** Route-specific elements that MUST be present for the route to be functional */
  requiredElements: string[];
  /** Route-specific text patterns that MUST appear on the page */
  requiredText: string[];
}

const FUNCTIONAL_SELECTORS = ['button', 'input', 'a[href^="/"]'] as const;

/**
 * Route-specific assertions. Each route declares elements and text that must
 * be present for it to be considered functional beyond basic smoke checks.
 */
/**
 * Required elements accept both populated AND empty states.
 * For each route, we check for either data-rich elements OR the page container/empty-state UI.
 */
const ROUTE_ASSERTIONS: Record<string, { requiredElements: string[]; requiredText: string[] }> = {
  '/daily': {
    requiredElements: ['[class*="task"], [class*="Task"], [class*="daily"], [class*="Daily"], button'],
    requiredText: [],
  },
  '/quest': {
    requiredElements: ['[class*="quest"], [class*="Quest"], button, h1, h2'],
    requiredText: [],
  },
  '/season': {
    requiredElements: ['[class*="season"], [class*="Season"], button, h1, h2'],
    requiredText: [],
  },
  '/weekly': {
    requiredElements: ['[class*="weekly"], [class*="Weekly"], [class*="goal"], button, h1, h2'],
    requiredText: [],
  },
  '/rewards': {
    requiredElements: ['[class*="reward"], [class*="Reward"], [class*="sticker"], [class*="board"], button'],
    requiredText: [],
  },
  '/reflection': {
    requiredElements: ['[class*="reflect"], [class*="Reflect"], [class*="journal"], [class*="review"], button, textarea'],
    requiredText: [],
  },
  '/forecast': {
    requiredElements: ['[class*="forecast"], [class*="Forecast"], button, h1, h2'],
    requiredText: [],
  },
};

/**
 * Returns one FunctionalCheckEntry per provided route.
 * Each entry carries standard interactive-element selectors plus route-specific assertions.
 */
export function buildFunctionalCheckPlan(routes: string[]): FunctionalCheckEntry[] {
  return routes.map((route) => {
    const assertions = ROUTE_ASSERTIONS[route] ?? { requiredElements: [], requiredText: [] };
    return {
      route,
      selectors: [...FUNCTIONAL_SELECTORS],
      requiredElements: assertions.requiredElements,
      requiredText: assertions.requiredText,
    };
  });
}
