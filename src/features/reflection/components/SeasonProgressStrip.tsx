import styled from 'styled-components';

interface Props {
  seasonName: string;
  questCompletionPct: number; // 0–1
  daysElapsedPct: number;     // 0–1
}

const Wrap = styled.div`
  padding: 12px 14px;
  background: ${({ theme }) => theme.colors.bg.card};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: 10px;
`;

const Title = styled.div`
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-weight: ${({ theme }) => theme.typography.weights.semibold};
  line-height: 1;
  color: ${({ theme }) => theme.colors.text.tertiary};
  letter-spacing: 0.06em;
  text-transform: uppercase;
  margin-bottom: 8px;
`;

const Row = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-weight: ${({ theme }) => theme.typography.weights.medium};
  line-height: 1.4;
  margin-top: 6px;

  & .name {
    color: ${({ theme }) => theme.colors.text.primary};
    min-width: 140px;
  }

  & .bar {
    flex: 1;
    height: 8px;
    background: rgba(88, 110, 117, 0.15);
    border-radius: 4px;
    overflow: hidden;
  }

  & .bar i {
    display: block;
    height: 100%;
    background: linear-gradient(
      90deg,
      ${({ theme }) => theme.colors.accent.purple},
      #2aa198
    );
    border-radius: 4px;
  }

  & .pct {
    font-family: ${({ theme }) => theme.typography.fontFamily};
    font-size: ${({ theme }) => theme.typography.sizes.xs};
    font-weight: ${({ theme }) => theme.typography.weights.semibold};
    line-height: 1;
    color: ${({ theme }) => theme.colors.accent.purple};
    min-width: 32px;
    text-align: right;
  }
`;

export function SeasonProgressStrip({
  seasonName,
  questCompletionPct,
  daysElapsedPct,
}: Props) {
  return (
    <Wrap>
      <Title>{seasonName}</Title>
      <Row>
        <span className="name">Quest completion</span>
        <span className="bar">
          <i style={{ width: `${questCompletionPct * 100}%` }} />
        </span>
        <span className="pct">{Math.round(questCompletionPct * 100)}%</span>
      </Row>
      <Row>
        <span className="name">Days elapsed</span>
        <span className="bar">
          <i style={{ width: `${daysElapsedPct * 100}%` }} />
        </span>
        <span className="pct">{Math.round(daysElapsedPct * 100)}%</span>
      </Row>
    </Wrap>
  );
}

export default SeasonProgressStrip;
