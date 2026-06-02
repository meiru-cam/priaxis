import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  buildSeasonPayload,
  canSubmit,
  draftFromSeason,
  emptyDraft,
  resolveSeasonStatus,
  toIntOrZero,
  type SeasonWizardDraft,
} from '../features/season/components/SeasonWizardModal.utils';
import type { Season } from '../types/task';

function makeSeason(overrides: Partial<Season> = {}): Season {
  return {
    id: 's1',
    name: 'Existing season',
    description: '',
    category: 'career',
    startDate: '2026-01-01',
    endDate: '',
    status: 'active',
    important: false,
    context: '',
    attainable: '',
    motivation: '',
    reward: '',
    rewardTitle: '',
    rewardXP: 0,
    createdAt: '2026-01-01T00:00:00Z',
    ...overrides,
  } as Season;
}

function fullDraft(overrides: Partial<SeasonWizardDraft> = {}): SeasonWizardDraft {
  return {
    name: 'New season',
    description: 'desc',
    category: 'curiosity',
    startDate: '2026-06-01',
    endDate: '2026-12-31',
    important: true,
    context: 'ctx',
    attainable: 'att',
    motivation: 'mot',
    reward: 'rew',
    rewardTitle: 'Title',
    ...overrides,
  };
}

describe('toIntOrZero', () => {
  it('parses positive integers from strings and numbers', () => {
    expect(toIntOrZero(5)).toBe(5);
    expect(toIntOrZero('42')).toBe(42);
    expect(toIntOrZero('100abc')).toBe(100);
  });

  it('clamps invalid / negative input to 0', () => {
    expect(toIntOrZero('')).toBe(0);
    expect(toIntOrZero('abc')).toBe(0);
    expect(toIntOrZero(-3)).toBe(0);
    expect(toIntOrZero('-5')).toBe(0);
    expect(toIntOrZero(NaN)).toBe(0);
  });
});

describe('canSubmit', () => {
  const ok = { name: 'a', category: 'career', startDate: '2026-06-01' };

  it('requires name + category + startDate', () => {
    expect(canSubmit(ok)).toBe(true);
    expect(canSubmit({ ...ok, name: '   ' })).toBe(false);
    expect(canSubmit({ ...ok, category: '' })).toBe(false);
    expect(canSubmit({ ...ok, startDate: '' })).toBe(false);
  });
});

describe('resolveSeasonStatus', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-05-09T00:00:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('new season: future startDate is locked, today/past is active', () => {
    expect(resolveSeasonStatus('2026-12-01', null)).toBe('locked');
    expect(resolveSeasonStatus('2026-01-01', null)).toBe('active');
  });

  it('preserves completed/archived regardless of date', () => {
    const completed = makeSeason({ status: 'completed' });
    const archived = makeSeason({ status: 'archived' });
    expect(resolveSeasonStatus('2026-12-01', completed)).toBe('completed');
    expect(resolveSeasonStatus('2026-01-01', archived)).toBe('archived');
  });

  it('keeps paused if recompute would give active, but allows paused -> locked when date moves to future', () => {
    const paused = makeSeason({ status: 'paused' });
    expect(resolveSeasonStatus('2026-01-01', paused)).toBe('paused');
    expect(resolveSeasonStatus('2026-12-01', paused)).toBe('locked');
  });

  it('recomputes active from startDate for an active edit', () => {
    const active = makeSeason({ status: 'active' });
    expect(resolveSeasonStatus('2026-01-01', active)).toBe('active');
    expect(resolveSeasonStatus('2026-12-01', active)).toBe('locked');
  });
});

describe('buildSeasonPayload', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-05-09T00:00:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('creating: trims strings and keeps optional fields undefined when blank', () => {
    const draft = fullDraft({ description: '   ', context: '', motivation: '   ' });
    const out = buildSeasonPayload(draft, null);
    expect(out.description).toBeUndefined();
    expect(out.context).toBeUndefined();
    expect(out.motivation).toBeUndefined();
    expect(out.name).toBe('New season');
    // level/experience were removed from the Season type in v23b — derived on read.
    expect(out).not.toHaveProperty('level');
    expect(out).not.toHaveProperty('experience');
  });

  it('creating: never writes rewardXP (the field was dropped from the form)', () => {
    expect(buildSeasonPayload(fullDraft(), null).rewardXP).toBeUndefined();
  });

  it('editing: never writes level/experience (fields removed in v23b; derived on read)', () => {
    // Season.level/experience are derived at read time. buildSeasonPayload must
    // not write them at all so no stale frozen cache is propagated on edit.
    const prev = makeSeason({});
    const out = buildSeasonPayload(fullDraft(), prev);
    expect(out).not.toHaveProperty('level');
    expect(out).not.toHaveProperty('experience');
  });

  it('editing: leaves rewardXP off the patch so the prior value is preserved by the store merge', () => {
    const prev = makeSeason({ rewardXP: 500 });
    const out = buildSeasonPayload(fullDraft(), prev);
    expect('rewardXP' in out).toBe(false);
  });

  it('editing: preserves completed status even if date would re-open it', () => {
    const prev = makeSeason({ status: 'completed' });
    const out = buildSeasonPayload(fullDraft({ startDate: '2026-01-01' }), prev);
    expect(out.status).toBe('completed');
  });
});

describe('emptyDraft', () => {
  it('returns a zeroed draft with today as startDate', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-05-09T00:00:00Z'));
    const draft = emptyDraft();
    expect(draft.name).toBe('');
    expect(draft.category).toBe('career');
    expect(draft.startDate).toBe('2026-05-09');
    expect(draft.reward).toBe('');
    expect(draft.rewardTitle).toBe('');
    vi.useRealTimers();
  });
});

describe('draftFromSeason', () => {
  it('coerces null/missing optional fields to empty strings', () => {
    const season = makeSeason({
      description: undefined,
      endDate: undefined,
      context: undefined,
      reward: undefined,
      rewardTitle: undefined,
    });
    const draft = draftFromSeason(season);
    expect(draft.description).toBe('');
    expect(draft.endDate).toBe('');
    expect(draft.context).toBe('');
    expect(draft.reward).toBe('');
    expect(draft.rewardTitle).toBe('');
  });
});
