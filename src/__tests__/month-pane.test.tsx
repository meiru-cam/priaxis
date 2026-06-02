import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { MemoryRouter } from 'react-router-dom';
import { solarizedLight } from '../styles/theme';
import { MonthPane } from '../features/reflection/panes/MonthPane';

function renderPane() {
  return render(
    <MemoryRouter>
      <ThemeProvider theme={solarizedLight}>
        <MonthPane dateKey="2026-05" />
      </ThemeProvider>
    </MemoryRouter>,
  );
}

describe('MonthPane', () => {
  it('renders 4 stat cards', () => {
    renderPane();
    // Stat-card headers live in <h4>; panel headers in <h3>. Scope to h4 to disambiguate.
    expect(screen.getAllByText(/quests/i, { selector: 'h4' }).length).toBeGreaterThan(0);
    expect(screen.getByText(/active days/i, { selector: 'h4' })).toBeInTheDocument();
    expect(screen.getByText(/skills/i, { selector: 'h4' })).toBeInTheDocument();
    expect(screen.getByText(/season/i, { selector: 'h4' })).toBeInTheDocument();
  });
  it('renders the season-progress strip', () => {
    renderPane();
    expect(screen.getByText(/season progress/i)).toBeInTheDocument();
  });
});
