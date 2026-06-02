import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { MemoryRouter, Routes, Route, Navigate } from 'react-router-dom';
import { solarizedLight } from '../styles/theme';
import { ReflectionPage } from '../features/reflection/ReflectionPage';

function renderRoute(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ThemeProvider theme={solarizedLight}>
        <Routes>
          <Route path="/reflection" element={<ReflectionPage />} />
          <Route path="/weekly" element={<Navigate to="/reflection?period=week" replace />} />
        </Routes>
      </ThemeProvider>
    </MemoryRouter>
  );
}

describe('ReflectionPage skeleton', () => {
  it('renders the page header + period switcher', () => {
    renderRoute('/reflection?period=week');
    expect(screen.getByRole('heading', { level: 2, name: /reflection/i })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /week/i }).length).toBeGreaterThan(0);
  });

  it('/weekly redirects to /reflection?period=week', () => {
    renderRoute('/weekly');
    // After redirect, ReflectionPage should be on screen
    expect(screen.getByRole('heading', { level: 2, name: /reflection/i })).toBeInTheDocument();
    // Week button should be active (aria-pressed=true)
    expect(screen.getByRole('button', { name: /^week/i }).getAttribute('aria-pressed')).toBe('true');
  });
});
