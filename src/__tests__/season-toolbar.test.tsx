import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { solarizedLight } from '../styles/theme';
import { SeasonToolbar } from '../features/season/components/SeasonToolbar';

beforeEach(() => localStorage.clear());

describe('SeasonToolbar', () => {
  it('renders view-mode segmented control', () => {
    const onViewModeChange = vi.fn();
    render(
      <ThemeProvider theme={solarizedLight}>
        <SeasonToolbar
          viewMode="story"
          onViewModeChange={onViewModeChange}
          availableValues={[]}
          selectedValues={[]}
          onSelectedValuesChange={() => {}}
        />
      </ThemeProvider>,
    );
    expect(screen.getByText(/story map/i)).toBeInTheDocument();
    expect(screen.getByText(/card grid/i)).toBeInTheDocument();
  });

  it('clicking grid toggle calls onViewModeChange', () => {
    const onViewModeChange = vi.fn();
    render(
      <ThemeProvider theme={solarizedLight}>
        <SeasonToolbar
          viewMode="story"
          onViewModeChange={onViewModeChange}
          availableValues={[]}
          selectedValues={[]}
          onSelectedValuesChange={() => {}}
        />
      </ThemeProvider>,
    );
    fireEvent.click(screen.getByText(/card grid/i));
    expect(onViewModeChange).toHaveBeenCalledWith('grid');
  });

  it('renders value filter chips', () => {
    render(
      <ThemeProvider theme={solarizedLight}>
        <SeasonToolbar
          viewMode="story"
          onViewModeChange={() => {}}
          availableValues={['career', 'finance']}
          selectedValues={[]}
          onSelectedValuesChange={() => {}}
        />
      </ThemeProvider>,
    );
    expect(screen.getByText(/career/i)).toBeInTheDocument();
    expect(screen.getByText(/finance/i)).toBeInTheDocument();
  });

  it('clicking chip toggles selection (multi-select)', () => {
    const onChange = vi.fn();
    render(
      <ThemeProvider theme={solarizedLight}>
        <SeasonToolbar
          viewMode="story"
          onViewModeChange={() => {}}
          availableValues={['career', 'finance']}
          selectedValues={['career']}
          onSelectedValuesChange={onChange}
        />
      </ThemeProvider>,
    );
    fireEvent.click(screen.getByText(/finance/i));
    expect(onChange).toHaveBeenCalledWith(['career', 'finance']);
  });

  it('clicking selected chip removes it', () => {
    const onChange = vi.fn();
    render(
      <ThemeProvider theme={solarizedLight}>
        <SeasonToolbar
          viewMode="story"
          onViewModeChange={() => {}}
          availableValues={['career', 'finance']}
          selectedValues={['career']}
          onSelectedValuesChange={onChange}
        />
      </ThemeProvider>,
    );
    fireEvent.click(screen.getByText(/career/i));
    expect(onChange).toHaveBeenCalledWith([]);
  });
});
