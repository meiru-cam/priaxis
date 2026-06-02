import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { MemoryRouter } from 'react-router-dom';
import { solarizedLight } from '../styles/theme';
import { QuarterPane } from '../features/reflection/panes/QuarterPane';

describe('QuarterPane', () => {
  it('renders 3 stat cards + value allocation chart', () => {
    render(
      <MemoryRouter>
        <ThemeProvider theme={solarizedLight}>
          <QuarterPane dateKey="2026-Q2" />
        </ThemeProvider>
      </MemoryRouter>,
    );
    expect(screen.getByText(/seasons/i, { selector: 'h4' })).toBeInTheDocument();
    expect(screen.getByText(/value alignment/i)).toBeInTheDocument();
    expect(screen.getByText(/skill leader/i)).toBeInTheDocument();
    expect(screen.getByText(/value xp allocation/i)).toBeInTheDocument();
  });
});
