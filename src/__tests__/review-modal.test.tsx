import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from 'styled-components';
import { solarizedLight } from '../styles/theme';
import { ReviewModal } from '../features/reflection/components/ReviewModal';
import { useJournalStore } from '../stores/journal-store';

const initial = useJournalStore.getState();
beforeEach(() => useJournalStore.setState(initial));

function renderModal(period: 'week' | 'month' | 'quarter' | 'year' = 'week') {
  return render(
    <MemoryRouter initialEntries={[`/reflection?period=${period}`]}>
      <ThemeProvider theme={solarizedLight}>
        <ReviewModal isOpen period={period} dateKey={period === 'week' ? '2026-W19' : '2026-05'} onClose={vi.fn()} />
      </ThemeProvider>
    </MemoryRouter>,
  );
}

describe('ReviewModal', () => {
  it('renders 4 textarea sections + optional affirmation', () => {
    renderModal();
    expect(screen.getByLabelText(/successes/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/gratitude/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/adventures/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/excitements/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/affirmation/i)).toBeInTheDocument();
  });

  it('shows period-aware title', () => {
    renderModal('quarter');
    expect(screen.getByRole('heading', { name: /quarterly review/i })).toBeInTheDocument();
  });

  it('promotes draft to reviews[period] on close', async () => {
    const onClose = vi.fn();
    render(
      <MemoryRouter initialEntries={['/reflection?period=week']}>
        <ThemeProvider theme={solarizedLight}>
          <ReviewModal isOpen period="week" dateKey="2026-W19" onClose={onClose} />
        </ThemeProvider>
      </MemoryRouter>,
    );
    const successes = screen.getByLabelText(/successes/i) as HTMLTextAreaElement;
    fireEvent.change(successes, { target: { value: 'Shipped reflection redesign' } });
    // The new modal has multiple "save" buttons (Save draft + Save · ⌘↵); click the primary Save.
    fireEvent.click(screen.getByRole('button', { name: /^save review/i }));
    await waitFor(() => {
      expect(useJournalStore.getState().reviews.week.length).toBe(1);
    });
    expect(useJournalStore.getState().reviews.week[0].successes[0].content).toMatch(/shipped/i);
    expect(onClose).toHaveBeenCalled();
  });
});
