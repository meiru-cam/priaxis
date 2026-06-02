import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { solarizedLight } from '../styles/theme';
import { DailySuccessModal } from '../features/daily/components/DailySuccessModal';
import { useJournalStore } from '../stores/journal-store';

const initial = useJournalStore.getState();

let originalFetch: typeof globalThis.fetch;

beforeEach(() => {
  useJournalStore.setState(initial);
  // useDailyAffirmation fires a fetch — stub it so tests don't hit the bridge.
  originalFetch = globalThis.fetch;
  globalThis.fetch = vi.fn(async () => new Response(JSON.stringify({
    date: '2026-05-06',
    text: 'You are enough.',
    source: 'seed',
    fromFallback: false,
  }), { status: 200, headers: { 'content-type': 'application/json' } })) as unknown as typeof globalThis.fetch;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

const TARGET_DATE = new Date(2026, 4, 6); // 2026-05-06 (month is 0-indexed)

function renderModal() {
  return render(
    <ThemeProvider theme={solarizedLight}>
      <DailySuccessModal isOpen onClose={vi.fn()} date={TARGET_DATE} />
    </ThemeProvider>,
  );
}

describe('DailySuccessModal — excitements field', () => {
  it('renders Excitements inputs alongside Successes, Gratitude, Adventures', () => {
    renderModal();
    expect(screen.getByRole('heading', { name: /excitements/i })).toBeInTheDocument();
    // Three labelled inputs ("Excitements 1", "Excitements 2", "Excitements 3")
    const inputs = screen.getAllByLabelText(/excitements\s*\d/i);
    expect(inputs).toHaveLength(3);
  });

  it('saves excitements into the daily entry', async () => {
    renderModal();
    const inputs = screen.getAllByLabelText(/excitements\s*\d/i) as HTMLTextAreaElement[];
    fireEvent.change(inputs[0], { target: { value: 'Got a surprise paper recommendation' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() => {
      const entry = useJournalStore.getState().reviews.day.find((r) => r.dateKey === '2026-05-06');
      expect(entry).toBeDefined();
      expect(entry?.excitements?.[0]?.content).toMatch(/surprise paper/i);
    });
  });
});
