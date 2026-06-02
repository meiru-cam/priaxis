import styled from 'styled-components';
import type { QuestDelta } from '../../../types/reflection';

interface QuestProgressSidebarProps {
  deltas: QuestDelta[];
}

// Category colour map. Matches the plan/spec — kept inline because there's no
// global category palette token yet. Adventure/craft share the Solarized green
// to keep the sidebar palette tight (5 distinct hues).
const CATEGORY_COLORS: Record<string, string> = {
  career: '#ea580c',
  curiosity: '#7c3aed',
  connect: '#db2777',
  finance: '#2563eb',
  adventure: '#859900',
  craft: '#859900',
};

const fallback = '#9ca3af';

const Card = styled.aside`
  background: ${({ theme }) => theme.colors.bg.card};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: 12px;
  padding: 14px 14px 12px;
  font-family: ${({ theme }) => theme.typography.fontFamily};
  color: ${({ theme }) => theme.colors.text.primary};

  & h3 {
    margin: 0 0 10px;
    font-size: ${({ theme }) => theme.typography.sizes.sm};
    font-weight: 600;
    letter-spacing: 0.02em;
    color: ${({ theme }) => theme.colors.text.secondary};
    text-transform: uppercase;
  }
`;

const Row = styled.div`
  display: grid;
  grid-template-columns: 4px 1fr auto;
  gap: 8px;
  align-items: center;
  padding: 6px 0;

  & + & {
    border-top: 1px dashed ${({ theme }) => theme.colors.border.secondary};
  }
`;

const Bar = styled.span<{ $color: string }>`
  width: 4px;
  height: 100%;
  min-height: 24px;
  background: ${({ $color }) => $color};
  border-radius: 2px;
`;

const Body = styled.div`
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;

  & .title {
    font-size: ${({ theme }) => theme.typography.sizes.sm};
    font-weight: 500;
    color: ${({ theme }) => theme.colors.text.primary};
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

const Progress = styled.div`
  position: relative;
  height: 6px;
  background: ${({ theme }) => theme.colors.bg.tertiary};
  border-radius: 3px;
  overflow: hidden;
`;

const PrevFill = styled.span<{ $pct: number }>`
  position: absolute;
  inset: 0 auto 0 0;
  width: ${({ $pct }) => `${Math.max(0, Math.min(100, $pct))}%`};
  background: ${({ theme }) => theme.colors.bg.secondary};
`;

const NewFill = styled.span<{ $start: number; $end: number }>`
  position: absolute;
  top: 0;
  bottom: 0;
  left: ${({ $start }) => `${Math.max(0, Math.min(100, $start))}%`};
  width: ${({ $start, $end }) => `${Math.max(0, Math.min(100, $end) - Math.max(0, $start))}%`};
  background: ${({ theme }) => theme.colors.accent.purple};
`;

const DeltaNum = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-weight: 600;
  color: ${({ theme }) => theme.colors.accent.purple};
  white-space: nowrap;
`;

const Empty = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-style: italic;
  color: ${({ theme }) => theme.colors.text.tertiary};
  padding: 10px 2px 4px;
`;

export function QuestProgressSidebar({ deltas }: QuestProgressSidebarProps) {
  const top = deltas.slice(0, 5);

  return (
    <Card>
      <h3>Quest deltas this week</h3>
      {top.length === 0 ? (
        <Empty>No quest movement this period.</Empty>
      ) : (
        top.map((d) => {
          const color = (d.category && CATEGORY_COLORS[d.category]) || fallback;
          const startPct = d.startProgress * 100;
          const endPct = d.endProgress * 100;
          const deltaPct = Math.round(d.delta * 100);
          return (
            <Row key={d.id}>
              <Bar $color={color} />
              <Body>
                <span className="title" title={d.title}>{d.title}</span>
                <Progress>
                  <PrevFill $pct={startPct} />
                  <NewFill $start={startPct} $end={endPct} />
                </Progress>
              </Body>
              <DeltaNum>+{deltaPct}%</DeltaNum>
            </Row>
          );
        })
      )}
    </Card>
  );
}

export default QuestProgressSidebar;
