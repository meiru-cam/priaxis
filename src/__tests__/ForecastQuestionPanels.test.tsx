import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { themes } from '../styles/theme';
import { ForecastQuestionPanels } from '../features/forecast/ForecastQuestionPanels';
import type { Forecast } from '../types/forecast';

// Stub the game store selectors used by the component.
vi.mock('../stores', async (orig) => {
  const actual = await orig<typeof import('../stores')>();
  return {
    ...actual,
    useGameStore: (selector: (s: unknown) => unknown) =>
      selector({ entities: { seasons: [], quests: [], tasks: [], habits: [], rewards: [] } }),
  };
});

const theme = themes.dark.solarized;
const wrap = (ui: React.ReactNode) =>
  render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);

const fc = (over: Partial<Forecast>): Forecast => ({
  id: 'f1',
  question: 'q?',
  type: 'quest',
  linkedEntities: [{ kind: 'quest', id: 'quest-1', name: 'Ch4' }],
  horizon: { until: '2026-12-31', days: 30 },
  probability: 0.5,
  ci90: [0.4, 0.6],
  rationale: '',
  evidence: [],
  swing: 0,
  generatedAt: '2026-05-28T00:00:00Z',
  ...over,
});

const resolvedFc = (over: Partial<Forecast>): Forecast =>
  fc({ resolvedAt: '2026-05-01T00:00:00Z', actualOutcome: true, ...over });

describe('ForecastQuestionPanels', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders open forecasts on tab="open"', () => {
    const onSelect = vi.fn();
    wrap(
      <ForecastQuestionPanels
        forecasts={[fc({ id: 'f1', question: 'Open 1?' }), fc({ id: 'f2', question: 'Open 2?' })]}
        onSelect={onSelect}
        grouping="flat"
        tab="open"
      />,
    );
    expect(screen.getByText('Open 1?')).toBeInTheDocument();
    expect(screen.getByText('Open 2?')).toBeInTheDocument();
  });

  it('does not show resolved forecasts on tab="open"', () => {
    wrap(
      <ForecastQuestionPanels
        forecasts={[
          fc({ id: 'f1', question: 'Open question?' }),
          resolvedFc({ id: 'r1', question: 'Resolved question?' }),
        ]}
        onSelect={vi.fn()}
        grouping="flat"
        tab="open"
      />,
    );
    expect(screen.getByText('Open question?')).toBeInTheDocument();
    expect(screen.queryByText(/Resolved question/)).not.toBeInTheDocument();
  });

  it('renders empty state when no open forecasts on tab="open"', () => {
    wrap(
      <ForecastQuestionPanels
        forecasts={[resolvedFc({ id: 'r1', question: 'Resolved?' })]}
        onSelect={vi.fn()}
        grouping="flat"
        tab="open"
      />,
    );
    expect(screen.getByText(/No open forecasts/)).toBeInTheDocument();
  });

  it('renders resolved forecasts on tab="resolved"', () => {
    wrap(
      <ForecastQuestionPanels
        forecasts={[resolvedFc({ id: 'r1', question: 'Did it happen?' })]}
        onSelect={vi.fn()}
        grouping="flat"
        tab="resolved"
      />,
    );
    expect(screen.getByText(/Did it happen/)).toBeInTheDocument();
    expect(screen.getByText(/YES/)).toBeInTheDocument();
  });

  it('renders empty state for resolved when no resolved forecasts', () => {
    wrap(
      <ForecastQuestionPanels
        forecasts={[fc({ id: 'f1', question: 'Open?' })]}
        onSelect={vi.fn()}
        grouping="flat"
        tab="resolved"
      />,
    );
    expect(screen.getByText(/No resolved forecasts yet/)).toBeInTheDocument();
  });

  it('renders accordions per type when grouping="type" tab="open"', () => {
    wrap(
      <ForecastQuestionPanels
        forecasts={[fc({ id: 'a', type: 'quest' }), fc({ id: 'b', type: 'habit' })]}
        onSelect={vi.fn()}
        grouping="type"
        tab="open"
      />,
    );
    expect(screen.getAllByRole('group').length).toBeGreaterThan(0);
    expect(screen.getByText(/^quest/i)).toBeInTheDocument();
    expect(screen.getByText(/^habit/i)).toBeInTheDocument();
  });
});
