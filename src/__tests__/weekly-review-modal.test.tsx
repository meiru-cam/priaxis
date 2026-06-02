import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { solarizedLight } from '../styles/theme';
import { WeeklyReviewModal } from '../features/weekly/components/WeeklyReviewModal';
import { useJournalStore } from '../stores/journal-store';

const initial = useJournalStore.getState();
let originalFetch: typeof globalThis.fetch;
let posted: Array<{ url: string; body: unknown }>;

function seedDraft() {
  useJournalStore.setState(initial, true);
  useJournalStore.getState().addReviewDraft({
    id: 'rd_w1', type: 'weekly', date: '2026-05-18', draftStatus: 'pending', isDraft: true, aiGenerated: true,
    createdAt: '2026-05-25T00:00:00Z', updatedAt: '2026-05-25T00:00:00Z',
    rawInput: { date: '2026-05-18', type: 'weekly', tasks: { completed: [], missed: [] }, habits: [], activeQuests: [], dailySuccesses: [] },
    aiOutput: { challenges: 'too many meetings', nextWeekAdjustments: 'block focus time', mood: 'great', satisfaction: 3 },
    traceId: 'tw1',
  } as never);
}

beforeEach(() => {
  posted = [];
  seedDraft();
  originalFetch = globalThis.fetch;
  globalThis.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    posted.push({ url: String(url), body: init?.body ? JSON.parse(String(init.body)) : null });
    return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
  }) as unknown as typeof globalThis.fetch;
});
afterEach(() => { globalThis.fetch = originalFetch; });

function renderModal(onClose = vi.fn()) {
  return render(
    <ThemeProvider theme={solarizedLight}>
      <WeeklyReviewModal isOpen onClose={onClose} draftId="rd_w1" />
    </ThemeProvider>,
  );
}
const verdicts = () => posted.filter((p) => p.url.includes('/api/game/verdicts')).map((p) => p.body as Record<string, unknown>);

describe('WeeklyReviewModal', () => {
  it('save with no edits posts an accept verdict with traceId + type weekly', async () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: /save review/i }));
    await waitFor(() => expect(verdicts()).toHaveLength(1));
    expect(verdicts()[0]).toMatchObject({ type: 'weekly', outcome: 'accept', traceId: 'tw1' });
  });

  it('save after editing challenges posts an edit verdict', async () => {
    renderModal();
    fireEvent.change(screen.getByLabelText(/challenges/i), { target: { value: 'rewritten challenge' } });
    fireEvent.click(screen.getByRole('button', { name: /save review/i }));
    await waitFor(() => expect(verdicts()).toHaveLength(1));
    expect(verdicts()[0].outcome).toBe('edit');
  });

  it('dismiss posts a reject verdict and marks the draft reviewed', async () => {
    renderModal();
    fireEvent.click(screen.getByRole('button', { name: /dismiss/i }));
    await waitFor(() => expect(verdicts()).toHaveLength(1));
    expect(verdicts()[0].outcome).toBe('reject');
    expect(useJournalStore.getState().getReviewDrafts().find((d) => d.id === 'rd_w1')?.draftStatus).toBe('reviewed');
  });
});
