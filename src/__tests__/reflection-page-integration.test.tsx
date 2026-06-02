import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { MemoryRouter } from 'react-router-dom';
import { solarizedLight } from '../styles/theme';
import { ReflectionPage } from '../features/reflection/ReflectionPage';
import { useJournalStore } from '../stores/journal-store';

const initial = useJournalStore.getState();
beforeEach(() => useJournalStore.setState(initial));

vi.mock('../services/llm-client', () => ({
  callLLM: vi.fn(async () => ({ narrative: 'mocked' })),
}));

// Heavy jsdom render tests; the default 5s per-test timeout is too tight when
// the full suite runs them under load (they pass comfortably in isolation).
describe('ReflectionPage integration', () => {
  it('clicking "Write weekly review" opens the modal, save writes a review', async () => {
    render(
      <MemoryRouter initialEntries={['/reflection?period=week']}>
        <ThemeProvider theme={solarizedLight}>
          <ReflectionPage />
        </ThemeProvider>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: /write weekly review/i }));
    expect(screen.getByRole('heading', { name: /weekly review/i })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/successes/i), { target: { value: 'shipped reflection' } });
    fireEvent.click(screen.getByRole('button', { name: /save review/i }));
    await waitFor(() => expect(useJournalStore.getState().reviews.week.length).toBe(1));
  });

  it('renders SavedItemsSection below the active pane', () => {
    render(
      <MemoryRouter initialEntries={['/reflection?period=week']}>
        <ThemeProvider theme={solarizedLight}>
          <ReflectionPage />
        </ThemeProvider>
      </MemoryRouter>,
    );
    expect(screen.getByText(/past · week/i)).toBeInTheDocument();
  });

  it('clicking a saved review row re-opens the modal at that dateKey', async () => {
    // Seed a saved review at an older dateKey so the row has something to click.
    useJournalStore.setState((s) => ({
      ...s,
      reviews: {
        ...s.reviews,
        week: [{
          id: 'rev-week-2026-W10',
          period: 'week',
          dateKey: '2026-W10',
          createdAt: '2026-03-09T00:00:00.000Z',
          updatedAt: '2026-03-09T00:00:00.000Z',
          successes: [{ content: 'old week win' }],
          gratitude: [], adventures: [], excitements: [],
        }],
      },
    }));
    render(
      <MemoryRouter initialEntries={['/reflection?period=week']}>
        <ThemeProvider theme={solarizedLight}>
          <ReflectionPage />
        </ThemeProvider>
      </MemoryRouter>,
    );
    // Modal isn't open yet.
    expect(screen.queryByRole('heading', { name: /weekly review/i })).toBeNull();
    // Click the saved row → modal opens, textarea pre-fills with the saved review.
    fireEvent.click(screen.getByRole('button', { name: /open saved item for 2026-W10/i }));
    expect(screen.getByRole('heading', { name: /weekly review/i })).toBeInTheDocument();
    const successes = screen.getByLabelText(/successes/i) as HTMLTextAreaElement;
    expect(successes.value).toMatch(/old week win/);
  });

  it('opening a different saved row remounts the modal with fresh content', async () => {
    // Regression for the cross-period content leak: the modal must NOT retain
    // textarea state across (period, dateKey) changes. Previously a missing
    // `key` on ReviewModal kept the same instance across changes, so typing in
    // one period's modal could be saved under another period's bucket.
    useJournalStore.setState((s) => ({
      ...s,
      reviews: {
        ...s.reviews,
        week: [
          {
            id: 'rev-week-2026-W10', period: 'week', dateKey: '2026-W10',
            createdAt: '2026-03-09', updatedAt: '2026-03-09',
            successes: [{ content: 'week 10 content' }],
            gratitude: [], adventures: [], excitements: [],
          },
          {
            id: 'rev-week-2026-W11', period: 'week', dateKey: '2026-W11',
            createdAt: '2026-03-16', updatedAt: '2026-03-16',
            successes: [{ content: 'week 11 content' }],
            gratitude: [], adventures: [], excitements: [],
          },
        ],
      },
    }));
    render(
      <MemoryRouter initialEntries={['/reflection?period=week']}>
        <ThemeProvider theme={solarizedLight}>
          <ReflectionPage />
        </ThemeProvider>
      </MemoryRouter>,
    );
    // Open the W10 row; textarea pre-fills with W10's content.
    fireEvent.click(screen.getByRole('button', { name: /open saved item for 2026-W10/i }));
    let successes = screen.getByLabelText(/successes/i) as HTMLTextAreaElement;
    expect(successes.value).toMatch(/week 10 content/);
    // Cancel + open W11; textarea must reflect W11, not retain W10.
    // Two Cancel buttons exist (close × has aria-label "Cancel"); either closes.
    fireEvent.click(screen.getAllByRole('button', { name: /^cancel$/i })[0]);
    fireEvent.click(screen.getByRole('button', { name: /open saved item for 2026-W11/i }));
    successes = screen.getByLabelText(/successes/i) as HTMLTextAreaElement;
    expect(successes.value).toMatch(/week 11 content/);
    expect(successes.value).not.toMatch(/week 10/);
  });
}, 20000);
