import { useMemo, useState } from 'react';
import styled, { useTheme } from 'styled-components';
import type { Season, MainQuest, CustomTask } from '../../../types/task';
import { computeStoryPath, STORY_VIEWBOX } from '../../../lib/story-path';
import { getEffectiveQuestStatus, getEffectiveSeasonStatus } from '../../../lib/hierarchy-status';
import { getCategoryColor } from '../../../lib/category-colors';
import { QuestNode, type QuestNodeState } from './QuestNode';

interface Props {
  season: Season;
  quests: MainQuest[];
  linkedTasksByQuest: Record<string, CustomTask[]>;
}

const Lane = styled.article<{ $opacity: number }>`
  background: ${({ theme }) => theme.colors.bg.card};
  border: 1px solid ${({ theme }) => theme.colors.border.secondary};
  border-radius: 12px;
  padding: 14px 16px;
  opacity: ${({ $opacity }) => $opacity};
`;

const Header = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
`;

const Title = styled.h3`
  margin: 0;
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.base};
  font-weight: ${({ theme }) => theme.typography.weights.semibold};
  line-height: 1.2;
  color: ${({ theme }) => theme.colors.text.primary};
`;

const Meta = styled.span`
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-weight: ${({ theme }) => theme.typography.weights.normal};
  line-height: 1.2;
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

const PathSvg = styled.svg`
  width: 100%;
  height: 86px;
  display: block;
`;

const TasksPanel = styled.div`
  margin-top: 10px;
  padding: 10px 12px;
  background: ${({ theme }) => theme.colors.bg.tertiary};
  border-radius: 8px;
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: ${({ theme }) => theme.typography.weights.normal};
  line-height: 1.4;
`;

const TaskRow = styled.div`
  padding: 4px 0;
  color: ${({ theme }) => theme.colors.text.secondary};
`;

const Pager = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-top: 6px;
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-weight: ${({ theme }) => theme.typography.weights.normal};
  line-height: 1;
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

const PagerBtn = styled.button`
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.border.secondary};
  border-radius: 4px;
  padding: 2px 8px;
  cursor: pointer;
  &:disabled { opacity: 0.4; cursor: default; }
`;

const WINDOW = 6;

function deriveNodeState(
  quest: MainQuest,
  parentSeason: Season,
  isLatestNonDone: boolean,
): QuestNodeState {
  const eff = getEffectiveQuestStatus(quest, [parentSeason]);
  switch (eff) {
    case 'completed':
      return 'done';
    case 'paused':
      return 'paused';
    case 'locked':
      return 'locked';
    case 'archived':
      // Archived quests should normally be filtered upstream; if one leaks
      // through, dim it like paused rather than mis-render as active.
      console.warn(`[SeasonStoryLane] archived quest "${quest.title}" leaked into lane`);
      return 'paused';
    case 'active': {
      const past = quest.deadline && new Date(quest.deadline).getTime() < Date.now();
      if (past && (quest.progress ?? 0) < 100) return 'due';
      return isLatestNonDone ? 'active' : 'queued';
    }
    default: {
      // Exhaustiveness guard: if a future LifecycleStatus is added,
      // TypeScript will flag this.
      const _exhaustive: never = eff;
      void _exhaustive;
      return 'queued';
    }
  }
}

export function SeasonStoryLane({ season, quests, linkedTasksByQuest }: Props) {
  const theme = useTheme();
  const seasonStatus = getEffectiveSeasonStatus(season);
  const seasonOpacity = seasonStatus === 'paused' ? 0.6
    : seasonStatus === 'locked' ? 0.55
    : 1;
  const valueColor = useMemo(
    () => getCategoryColor(theme, season.values?.[0] || season.category || 'career'),
    [theme, season.values, season.category],
  );

  const ordered = useMemo(() => {
    return [...quests].sort((a, b) => {
      const at = a.unlockTime ? new Date(a.unlockTime).getTime() : new Date(a.createdAt).getTime();
      const bt = b.unlockTime ? new Date(b.unlockTime).getTime() : new Date(b.createdAt).getTime();
      return at - bt;
    });
  }, [quests]);

  const totalPages = Math.max(1, Math.ceil(ordered.length / WINDOW));
  const [page, setPage] = useState(0);
  const visibleQuests = ordered.slice(page * WINDOW, page * WINDOW + WINDOW);

  // Derive node states. The "active" quest must be computed against the full
  // ordered list, not the current page — otherwise paginating to page 2 would
  // incorrectly promote its first non-done quest to "active" while the real
  // active quest still lives on page 1.
  const globalLatestNonDoneIdx = ordered.findIndex(
    (q) => getEffectiveQuestStatus(q, [season]) !== 'completed',
  );
  const states: QuestNodeState[] = visibleQuests.map((q, i) => {
    const globalIdx = page * WINDOW + i;
    return deriveNodeState(q, season, globalIdx === globalLatestNonDoneIdx);
  });

  const activeIdx = states.findIndex((s) => s === 'active' || s === 'due');
  const lastDoneIdx = states.lastIndexOf('done');
  const fillIndex = activeIdx >= 0 ? activeIdx : lastDoneIdx;

  const path = computeStoryPath(visibleQuests.length, fillIndex, WINDOW);

  const [openId, setOpenId] = useState<string | null>(null);
  const toggle = (id: string) => setOpenId((cur) => (cur === id ? null : id));

  const completedCount = ordered.filter(
    (q) => getEffectiveQuestStatus(q, [season]) === 'completed',
  ).length;
  const progressPct = ordered.length > 0 ? Math.round((completedCount / ordered.length) * 100) : 0;

  const statusBadge = seasonStatus === 'locked'
    ? `🔒 starts ${season.startDate ?? ''}`
    : seasonStatus === 'paused' ? '⏸ paused'
    : null;

  return (
    <Lane $opacity={seasonOpacity} data-lane-status={seasonStatus}>
      <Header>
        <Title>{season.name}</Title>
        <Meta>
          {statusBadge && <span>{statusBadge} · </span>}
          {completedCount} of {ordered.length} · {progressPct}%
        </Meta>
      </Header>

      <PathSvg viewBox={`0 0 ${STORY_VIEWBOX.width} ${STORY_VIEWBOX.height}`} preserveAspectRatio="none">
        <path
          d={path.full}
          fill="none"
          stroke={`${valueColor}55`}
          strokeWidth="2.5"
        />
        <path
          d={path.active}
          fill="none"
          stroke={valueColor}
          strokeWidth="2.5"
        />
        {visibleQuests.map((q, i) => (
          <QuestNode
            key={q.id}
            x={path.nodes[i].x}
            y={path.nodes[i].y}
            state={states[i]}
            label={q.title}
            color={valueColor}
            onClick={() => toggle(q.id)}
          />
        ))}
      </PathSvg>

      {totalPages > 1 && (
        <Pager>
          <PagerBtn
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            disabled={page === 0}
            aria-label="previous page"
          >
            ‹
          </PagerBtn>
          <span>
            {page * WINDOW + 1}–{Math.min((page + 1) * WINDOW, ordered.length)} of {ordered.length}
          </span>
          <PagerBtn
            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            disabled={page === totalPages - 1}
            aria-label="next page"
          >
            ›
          </PagerBtn>
        </Pager>
      )}

      {openId && linkedTasksByQuest[openId]?.length ? (
        <TasksPanel>
          {linkedTasksByQuest[openId].map((t) => (
            <TaskRow key={t.id}>{t.name}</TaskRow>
          ))}
        </TasksPanel>
      ) : null}
    </Lane>
  );
}
