import styled from 'styled-components';

export type QuestNodeState = 'done' | 'active' | 'due' | 'paused' | 'locked' | 'queued';

interface QuestNodeProps {
  x: number;          // viewBox x (0–1000)
  y: number;          // viewBox y (0–86)
  state: QuestNodeState;
  label: string;
  sublabel?: string;
  index?: number;     // position number (1-based) for queued/locked nodes
  color?: string;     // value color for done/active fills
  onClick: () => void;
}

const NodeGroup = styled.g<{ $state: QuestNodeState; $clickable: boolean; $cx: number; $cy: number }>`
  cursor: ${({ $clickable }) => ($clickable ? 'pointer' : 'default')};
  opacity: ${({ $state }) => ($state === 'paused' || $state === 'locked' ? 0.55 : 1)};
  transition: transform 0.15s ease;
  /* SVG transform-origin defaults to (0,0); pin to the node center so hover scales in place. */
  transform-origin: ${({ $cx, $cy }) => `${$cx}px ${$cy}px`};
  &:hover {
    transform: ${({ $clickable }) => ($clickable ? 'scale(1.08)' : 'none')};
  }
`;

const HitArea = styled.rect`
  fill: transparent;
`;

const Dot = styled.circle<{ $state: QuestNodeState; $color?: string }>`
  fill: ${({ theme, $state, $color }) => {
    if ($state === 'done') return $color || theme.colors.accent.green;
    if ($state === 'active') return theme.colors.bg.primary;
    if ($state === 'due') return theme.colors.bg.primary;
    if ($state === 'paused') return theme.colors.bg.tertiary;
    return theme.colors.bg.tertiary;
  }};
  stroke: ${({ theme, $state, $color }) => {
    if ($state === 'active') return theme.colors.accent.purple;
    if ($state === 'due') return theme.colors.accent.gold;
    if ($state === 'done') return $color || theme.colors.accent.green;
    return theme.colors.border.secondary;
  }};
  stroke-width: ${({ $state }) => ($state === 'active' || $state === 'due' ? 2 : 1)};
  stroke-dasharray: ${({ $state }) => ($state === 'queued' ? '2 2' : 'none')};
`;

const Glyph = styled.text<{ $state: QuestNodeState }>`
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: 9px;
  font-weight: ${({ theme }) => theme.typography.weights.semibold};
  fill: ${({ theme, $state }) =>
    $state === 'active' ? theme.colors.accent.purple
    : $state === 'due' ? theme.colors.accent.gold
    : $state === 'paused' ? theme.colors.text.tertiary
    : theme.colors.text.inverse};
  text-anchor: middle;
  dominant-baseline: middle;
  pointer-events: none;
`;

const Label = styled.text`
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: 8px;
  font-weight: ${({ theme }) => theme.typography.weights.medium};
  fill: ${({ theme }) => theme.colors.text.primary};
  text-anchor: middle;
  pointer-events: none;
`;

const Sublabel = styled.text`
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: 7px;
  font-weight: ${({ theme }) => theme.typography.weights.normal};
  fill: ${({ theme }) => theme.colors.text.tertiary};
  text-anchor: middle;
  pointer-events: none;
`;

const STATE_GLYPH: Record<QuestNodeState, string> = {
  done: '✓',
  active: '▸',
  due: '!',
  paused: '⏸',
  locked: '🔒',
  queued: '',
};

export function QuestNode({
  x, y, state, label, sublabel, index, color, onClick,
}: QuestNodeProps) {
  const clickable = state !== 'locked' && state !== 'queued';
  const glyph = STATE_GLYPH[state] || (index !== undefined ? String(index) : '');

  return (
    <NodeGroup
      $state={state}
      $clickable={clickable}
      $cx={x}
      $cy={y}
      onClick={clickable ? onClick : undefined}
      data-node-state={state}
    >
      {/* Invisible hit-area so the clickable surface is the dot + label, not the 5px dot alone. */}
      <HitArea x={x - 40} y={y - 8} width={80} height={sublabel ? 40 : 32} />
      <Dot cx={x} cy={y} r={5} $state={state} $color={color} />
      {glyph && <Glyph x={x} y={y} $state={state}>{glyph}</Glyph>}
      <Label x={x} y={y + 16}>{label}</Label>
      {sublabel && <Sublabel x={x} y={y + 25}>{sublabel}</Sublabel>}
    </NodeGroup>
  );
}
