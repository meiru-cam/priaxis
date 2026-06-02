import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { Card } from '../components/ui';
import { solarizedDark } from '../styles/theme';

function renderTitle(node: React.ReactNode) {
  return render(<ThemeProvider theme={solarizedDark}>{node}</ThemeProvider>);
}

describe('Card.Title', () => {
  it('defaults to lg (1.125rem) when no size prop given', () => {
    renderTitle(<Card.Title>Hello</Card.Title>);
    const el = screen.getByText('Hello');
    expect(el).toHaveStyle({ fontSize: '1.125rem' });
  });

  it('renders sm (0.875rem) when size="sm"', () => {
    renderTitle(<Card.Title size="sm">Compact</Card.Title>);
    const el = screen.getByText('Compact');
    expect(el).toHaveStyle({ fontSize: '0.875rem' });
  });

  it('renders lg (1.125rem) when size="md" explicitly', () => {
    renderTitle(<Card.Title size="md">Default</Card.Title>);
    const el = screen.getByText('Default');
    expect(el).toHaveStyle({ fontSize: '1.125rem' });
  });
});
