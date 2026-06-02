import type { ReactNode } from 'react';
import styled from 'styled-components';
import { useTranslation } from '../../../lib/i18n/useTranslation';

interface TasksTodayPanelProps {
  /** Right-aligned controls (view toggle, refresh, add) */
  controls?: ReactNode;
  /** Free-text label shown below the title (e.g. "5 of 12 done") */
  meta?: ReactNode;
  children: ReactNode;
}

const Panel = styled.div`
  background: ${({ theme }) => theme.colors.bg.card};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: 12px;
  padding: 16px 18px;
  margin-bottom: 18px;
`;

const Head = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
  flex-wrap: wrap;
`;

const TitleBlock = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
`;

const Title = styled.h3`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.sizes.base};
  font-weight: 600;
  color: ${({ theme }) => theme.colors.text.primary};
`;

const Meta = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

const Controls = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
`;

const Body = styled.div``;

export function TasksTodayPanel({ controls, meta, children }: TasksTodayPanelProps) {
  const { t } = useTranslation();
  return (
    <Panel>
      <Head>
        <TitleBlock>
          <Title>{t('daily.tasks_today_title')}</Title>
          {meta && <Meta>{meta}</Meta>}
        </TitleBlock>
        {controls && <Controls>{controls}</Controls>}
      </Head>
      <Body>{children}</Body>
    </Panel>
  );
}

export default TasksTodayPanel;
