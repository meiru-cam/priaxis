import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { MemoryRouter } from 'react-router-dom';
import { solarizedLight } from '../styles/theme';
import { YearPane } from '../features/reflection/panes/YearPane';

function renderPane() {
  return render(
    <MemoryRouter>
      <ThemeProvider theme={solarizedLight}>
        <YearPane dateKey="2026" />
      </ThemeProvider>
    </MemoryRouter>,
  );
}

describe('YearPane', () => {
  it('renders 3 stat cards', () => {
    renderPane();
    expect(screen.getByText(/through-line/i, { selector: 'h4' })).toBeInTheDocument();
    expect(screen.getByText(/year xp/i, { selector: 'h4' })).toBeInTheDocument();
    expect(screen.getByText(/pattern/i, { selector: 'h4' })).toBeInTheDocument();
  });
  it('renders value-arc heatmap with 5 rows × 12 months', () => {
    renderPane();
    ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
      .forEach((m) => expect(screen.getByText(m)).toBeInTheDocument());
    ['Career', 'Curiosity', 'Connect', 'Finance', 'Adventure']
      .forEach((v) => expect(screen.getByText(v)).toBeInTheDocument());
  });
});
