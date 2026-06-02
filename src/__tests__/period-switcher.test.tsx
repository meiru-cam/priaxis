import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { MemoryRouter } from 'react-router-dom';
import { solarizedLight } from '../styles/theme';
import { PeriodSwitcher } from '../features/reflection/components/PeriodSwitcher';

function renderSwitcher(initialPeriod: 'week' | 'month' | 'quarter' | 'year' = 'week') {
  return render(
    <MemoryRouter initialEntries={[`/reflection?period=${initialPeriod}`]}>
      <ThemeProvider theme={solarizedLight}>
        <PeriodSwitcher />
      </ThemeProvider>
    </MemoryRouter>,
  );
}

describe('PeriodSwitcher', () => {
  it('renders 4 buttons (Week / Month / Quarter / Year)', () => {
    renderSwitcher();
    expect(screen.getByRole('button', { name: /week/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /month/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /quarter/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /year/i })).toBeInTheDocument();
  });

  it('marks the URL period as active', () => {
    renderSwitcher('month');
    const monthBtn = screen.getByRole('button', { name: /month/i });
    expect(monthBtn.getAttribute('aria-pressed')).toBe('true');
  });

  it('clicking a button updates URL search param', () => {
    renderSwitcher('week');
    fireEvent.click(screen.getByRole('button', { name: /quarter/i }));
    // MemoryRouter doesn't update window.location — verify the active state instead:
    expect(screen.getByRole('button', { name: /quarter/i }).getAttribute('aria-pressed')).toBe('true');
  });

  it('ArrowRight moves to next period', () => {
    renderSwitcher('week');
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByRole('button', { name: /month/i }).getAttribute('aria-pressed')).toBe('true');
  });

  it('ArrowLeft on Week wraps to Year (or no-op)', () => {
    renderSwitcher('week');
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    // Behaviour: no-op (clamp). Verify Week stays active.
    expect(screen.getByRole('button', { name: /week/i }).getAttribute('aria-pressed')).toBe('true');
  });

  it('does not navigate when arrow key is pressed inside a text input', () => {
    renderSwitcher('week');
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    // Dispatch from the input element so e.target is the <input>
    fireEvent.keyDown(input, { key: 'ArrowRight' });
    // Week should still be active (not advanced to month)
    expect(screen.getByRole('button', { name: /^week/i }).getAttribute('aria-pressed')).toBe('true');
    document.body.removeChild(input);
  });

  it('self-heals bogus URL period', () => {
    render(
      <MemoryRouter initialEntries={['/reflection?period=banana']}>
        <ThemeProvider theme={solarizedLight}>
          <PeriodSwitcher />
        </ThemeProvider>
      </MemoryRouter>,
    );
    // Falls back to ui-store default ('week') and renders week as active
    expect(screen.getByRole('button', { name: /^week/i }).getAttribute('aria-pressed')).toBe('true');
  });
});
