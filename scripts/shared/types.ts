// scripts/shared/types.ts
// Shared types for script-side use. These are minimal subsets of the
// canonical src/ types, kept separate to avoid scripts importing from src/.

/**
 * Minimal KGNode for script-side use.
 * Canonical type: src/lib/kg/types.ts
 */
export interface ScriptKGNode {
  id: string;
  type: string;
  label: string;
  confidence: number;
  status: string;
}

/**
 * Minimal GameEvent for script-side use.
 * Canonical type: src/types/event.ts
 */
export interface ScriptGameEvent {
  id: string;
  type: string;
  timestamp: string;
  entity: { type: string; id: string; name: string };
  details: Record<string, unknown>;
}

/**
 * Lore profile mirror for script-side use. Drives season auto-titling
 * (`generateAutoLoreTitle` on the client) and is read by personalization
 * code in `scripts/harness/personalization.ts`.
 * Canonical type: src/types/game-data.ts (`LoreProfile`).
 */
export interface LoreProfile {
  worldTheme: string;
  playerArchetype: string;
  taboos: string[];
  preferredTone: 'epic' | 'grounded' | 'playful';
  freeTextLore: string;
  version: number;
}
