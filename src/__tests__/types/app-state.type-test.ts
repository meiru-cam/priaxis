import { describe, it, expectTypeOf } from 'vitest';
import type { AppState } from '../../types/app-state';
import type { CustomTask, MainQuest, Season } from '../../types/task';

// NOTE: expectTypeOf assertions are compile-time only — esbuild strips them at
// vitest runtime, so these "pass" vacuously under `vitest run`. The real gate is
// `tsc -b --noEmit` (run via `npm run build`).

describe('AppState shape', () => {
  it('exposes the eight top-level slices', () => {
    expectTypeOf<AppState>().toHaveProperty('entities');
    expectTypeOf<AppState>().toHaveProperty('archive');
    expectTypeOf<AppState>().toHaveProperty('recurring');
    expectTypeOf<AppState>().toHaveProperty('seasonRestart');
    expectTypeOf<AppState>().toHaveProperty('profile');
    expectTypeOf<AppState>().toHaveProperty('execution');
    expectTypeOf<AppState>().toHaveProperty('rewards');
    expectTypeOf<AppState>().toHaveProperty('system');
  });
  it('types entities.tasks as CustomTask[]', () => {
    expectTypeOf<AppState['entities']['tasks']>().toEqualTypeOf<CustomTask[]>();
    expectTypeOf<AppState['entities']['quests']>().toEqualTypeOf<MainQuest[]>();
    expectTypeOf<AppState['entities']['seasons']>().toEqualTypeOf<Season[]>();
  });
});
