/**
 * Describe layer — turns numbers into readable strings without AI.
 *
 * Pure functions. Output is shape-stable so the UI can compose layout
 * around the strings without having to parse them.
 *
 * Tested in src/__tests__/forecast/describe.test.ts.
 */

import type { HabitStats, Projection, CompoundMetric } from './compute';

export interface DescriptionBundle {
  header: string;
  currentLine: string;
  trendLine: string | null;
  projectionLines: string[];
  counterfactualLines: string[];
  valueLine: string | null;
  confidenceCaption: string;
}

function formatPercent(rate: number): string {
  if (!Number.isFinite(rate)) return '0%';
  return `${Math.round(rate * 100)}%`;
}

function pluralize(count: number, singular: string, plural?: string): string {
  return count === 1 ? singular : (plural ?? `${singular}s`);
}

export function describeStats(habit: { name: string }, stats: HabitStats): {
  header: string;
  currentLine: string;
  trendLine: string | null;
  confidenceCaption: string;
} {
  const header = habit.name;
  const currentLine =
    stats.effectiveWindowDays === 0
      ? 'No data yet'
      : `${stats.completedDays} / ${stats.effectiveWindowDays} days completed (${formatPercent(stats.rate)})`;

  let trendLine: string | null = null;
  if (stats.trend === 'up') trendLine = 'Trending up over the last 7 days';
  else if (stats.trend === 'down') trendLine = 'Trending down over the last 7 days';
  else if (stats.trend === 'flat' && stats.effectiveWindowDays >= 14) trendLine = 'Holding steady';
  // 'insufficient' → no line; the confidence caption covers it.

  const confidenceCaption =
    stats.effectiveWindowDays < 14
      ? `Based on ${stats.effectiveWindowDays} ${pluralize(stats.effectiveWindowDays, 'day')} of data — too thin for a confident forecast yet.`
      : `Based on ${stats.effectiveWindowDays} days of data.`;

  return { header, currentLine, trendLine, confidenceCaption };
}

export function describeProjection(
  projection: Projection,
  compounds: CompoundMetric[],
  noun: string = 'completion',
): string[] {
  const lines: string[] = [];
  const rangeText = `${projection.marginLow}–${projection.marginHigh}`;
  const horizonMonths = Math.round(projection.horizonDays / 30);
  lines.push(
    `~${projection.expectedCompletions} ${pluralize(projection.expectedCompletions, noun)} over the next ${horizonMonths} months`,
  );
  lines.push(`(95% likely between ${rangeText})`);
  for (const m of compounds) {
    lines.push(`≈ ${m.value} ${m.unit} of ${m.label.toLowerCase()}`);
  }
  return lines;
}

export function describeCounterfactual(
  basis: Projection,
  alternative: Projection,
  compounds: CompoundMetric[],
  noun: string = 'completion',
): string[] {
  const lines: string[] = [];
  const horizonMonths = Math.round(alternative.horizonDays / 30);
  const direction = alternative.expectedCompletions >= basis.expectedCompletions ? '+' : '−';
  const delta = Math.abs(alternative.expectedCompletions - basis.expectedCompletions);

  lines.push(
    `At ${formatPercent(alternative.rateAssumption)}: ${alternative.expectedCompletions} ${pluralize(alternative.expectedCompletions, noun)} over ${horizonMonths} months (${direction}${delta} vs current pace)`,
  );

  for (const m of compounds) {
    lines.push(`  ≈ ${m.value} ${m.unit} of ${m.label.toLowerCase()}`);
  }
  return lines;
}

export interface ValueRef {
  label: string;
  /** Why it's relevant — short clause shown after the colon. */
  relation: string;
}

export function describeValueLine(values: ValueRef[]): string | null {
  if (values.length === 0) return null;
  if (values.length === 1) {
    return `Connects to a value you confirmed: ${values[0].label} — ${values[0].relation}.`;
  }
  const labels = values.map((v) => v.label).join(', ');
  return `Connects to values you confirmed: ${labels}.`;
}

/**
 * Composes everything into a single bundle for the UI.
 * UI owns layout; this function owns wording.
 */
export function describe(args: {
  habit: { name: string };
  stats: HabitStats;
  baseProjection: Projection;
  counterfactuals: Projection[];
  compounds: CompoundMetric[];
  values?: ValueRef[];
  noun?: string;
}): DescriptionBundle {
  const { habit, stats, baseProjection, counterfactuals, compounds, values = [], noun = 'completion' } = args;
  const top = describeStats(habit, stats);
  return {
    header: top.header,
    currentLine: top.currentLine,
    trendLine: top.trendLine,
    projectionLines: describeProjection(baseProjection, compounds, noun),
    counterfactualLines: counterfactuals.flatMap((cf) =>
      describeCounterfactual(baseProjection, cf, compounds, noun),
    ),
    valueLine: describeValueLine(values),
    confidenceCaption: top.confidenceCaption,
  };
}
