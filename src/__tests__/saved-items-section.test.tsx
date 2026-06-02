import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { solarizedLight } from '../styles/theme';
import { SavedItemsSection } from '../features/reflection/components/SavedItemsSection';
import type { Review } from '../types/reflection';

const review: Review = {
  id: 'r1', period: 'week', dateKey: '2026-W18',
  createdAt: '2026-05-04', updatedAt: '2026-05-04',
  successes: [{ content: 'Shipped audit' }], gratitude: [], adventures: [], excitements: [],
};

describe('SavedItemsSection', () => {
  it('renders one row per review (reports are not surfaced here)', () => {
    render(
      <ThemeProvider theme={solarizedLight}>
        <SavedItemsSection period="week" reviews={[review]} />
      </ThemeProvider>,
    );
    expect(screen.getByText(/2026-W18/i)).toBeInTheDocument();
    expect(screen.getByText(/Shipped audit/i)).toBeInTheDocument();
    // No "report" tag anywhere — reports are visualized inside the modal itself.
    expect(screen.queryByText(/^report$/i)).toBeNull();
  });
  it('shows empty state when nothing saved', () => {
    render(
      <ThemeProvider theme={solarizedLight}>
        <SavedItemsSection period="week" reviews={[]} />
      </ThemeProvider>,
    );
    expect(screen.getByText(/no saved/i)).toBeInTheDocument();
  });
  it('calls onOpenItem with the row dateKey when clicked', () => {
    const onOpenItem = vi.fn();
    render(
      <ThemeProvider theme={solarizedLight}>
        <SavedItemsSection period="week" reviews={[review]} onOpenItem={onOpenItem} />
      </ThemeProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: /open saved item for 2026-W18/i }));
    expect(onOpenItem).toHaveBeenCalledWith('2026-W18');
  });
});
