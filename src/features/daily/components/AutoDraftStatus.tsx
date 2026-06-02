/**
 * AutoDraftStatus
 *
 * Surfaces the staleness of the nightly auto-generated daily review.
 * Turns warn-colored when today's 20:00 review-agent run should have
 * produced a draft but didn't — an early signal that the cron has
 * failed silently (see scripts/agents/review-agent.ts + ecosystem.config.cjs).
 */

import styled from 'styled-components';
import { useJournalStore } from '../../../stores/journal-store';
import type { DailyReviewDraft, WeeklyReviewDraft } from '../../../types/review-draft';

/** Hour at which the review-agent cron fires (mirrors ecosystem.config.cjs). */
const AGENT_RUN_HOUR = 20;
/** Grace period after AGENT_RUN_HOUR before we call today's run missing. */
const GRACE_MINUTES = 30;

const Wrap = styled.span<{ $tone: 'ok' | 'warn' }>`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 999px;
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-weight: 500;
  letter-spacing: 0;
  line-height: 1;
  border: 1px solid
    ${({ theme, $tone }) =>
      $tone === 'warn'
        ? theme.colors.semantic.warning
        : theme.colors.border.secondary};
  background: ${({ $tone }) =>
    $tone === 'warn' ? 'rgba(203, 75, 22, 0.12)' : 'transparent'};
  color: ${({ theme, $tone }) =>
    $tone === 'warn'
      ? theme.colors.semantic.warning
      : theme.colors.text.tertiary};
  white-space: nowrap;
  cursor: help;
`;

function humanize(hours: number): string {
  if (hours < 1) return 'just now';
  if (hours < 24) return `${Math.round(hours)}h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? '1d ago' : `${days}d ago`;
}

function isDaily(
  d: DailyReviewDraft | WeeklyReviewDraft,
): d is DailyReviewDraft {
  const t = d.rawInput?.type ?? (d as { type?: string }).type;
  return t === 'daily';
}

/**
 * The most recent scheduled run time (AGENT_RUN_HOUR today if that's already
 * passed, otherwise yesterday). `graceExpired` is true once we've waited
 * GRACE_MINUTES past that run for pm2 + the agent to finish writing a draft.
 */
function lastExpectedRun(now: Date): { runTime: Date; graceExpired: boolean } {
  const runTime = new Date(now);
  runTime.setHours(AGENT_RUN_HOUR, 0, 0, 0);
  if (runTime > now) runTime.setDate(runTime.getDate() - 1);
  const graceCutoff = new Date(runTime.getTime() + GRACE_MINUTES * 60_000);
  return { runTime, graceExpired: now >= graceCutoff };
}

export function AutoDraftStatus() {
  const drafts = useJournalStore((s) => s.reviewDrafts);

  const latest = drafts
    .filter(isDaily)
    .filter((d) => d.aiGenerated)
    .reduce<DailyReviewDraft | null>((acc, d) => {
      if (!acc) return d;
      return new Date(d.createdAt) > new Date(acc.createdAt) ? d : acc;
    }, null);

  if (!latest) {
    return (
      <Wrap
        $tone="warn"
        title="No auto-drafts yet. Check: pm2 status review-agent-daily"
      >
        ⚠ no auto-drafts yet
      </Wrap>
    );
  }

  const now = new Date();
  const createdAt = new Date(latest.createdAt);
  const hoursAgo = (now.getTime() - createdAt.getTime()) / 3_600_000;
  const { runTime, graceExpired } = lastExpectedRun(now);
  // Stale only once we've waited past the grace window AND no draft from
  // that run (or later) exists — avoids flapping at 20:00 while the agent
  // is still writing.
  const stale = graceExpired && createdAt < runTime;

  return (
    <Wrap
      $tone={stale ? 'warn' : 'ok'}
      title={
        stale
          ? `Last auto-draft was ${humanize(hoursAgo)} — the ${AGENT_RUN_HOUR}:00 run has not produced today's draft. Check: pm2 logs review-agent-daily`
          : `Last nightly auto-draft ${humanize(hoursAgo)}. Next run at ${AGENT_RUN_HOUR}:00.`
      }
    >
      {stale ? '⚠' : '✓'} auto-draft {humanize(hoursAgo)}
    </Wrap>
  );
}
