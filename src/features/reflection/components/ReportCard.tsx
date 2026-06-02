import { useState } from 'react';
import styled from 'styled-components';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type {
  PeriodReport,
  QuestDelta,
  QuestRef,
  SeasonRef,
  ValueAlignmentBreakdown,
  ValueArcData,
  ValueTag,
} from '../../../types/reflection';
import { useTranslation, type TranslationKey } from '../../../lib/i18n/useTranslation';

interface Props {
  report?: PeriodReport;
  onRegenerate: () => Promise<void>;
}

const Wrap = styled.div`
  background: ${({ theme }) => `${theme.colors.accent.secondary}14`};
  border: 1px solid ${({ theme }) => `${theme.colors.accent.secondary}40`};
  border-radius: 10px;
  padding: 14px 16px;
  margin-bottom: 12px;
`;

const Head = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
`;

const Icon = styled.span`
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: linear-gradient(135deg, #268bd2, #2aa198);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: #fff;
  flex-shrink: 0;
`;

const Title = styled.h3`
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: ${({ theme }) => theme.typography.weights.semibold};
  color: ${({ theme }) => theme.colors.text.primary};
  margin: 0;
  line-height: 1.2;
`;

const RegenBtn = styled.button`
  margin-left: auto;
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: #2aa198;
  background: transparent;
  border: none;
  cursor: pointer;
  padding: 2px 6px;
  border-radius: 4px;
  &:hover:not(:disabled) {
    background: rgba(42, 161, 152, 0.1);
    text-decoration: underline;
  }
  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
    text-decoration: none;
  }
`;

const Body = styled.div`
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.secondary};
  line-height: 1.55;

  & > *:first-child { margin-top: 0; }
  & > *:last-child { margin-bottom: 0; }

  & p { margin: 0 0 8px; }
  & h1, & h2, & h3, & h4 {
    color: ${({ theme }) => theme.colors.text.primary};
    font-weight: 600;
    line-height: 1.3;
    margin: 14px 0 6px;
  }
  & h1 { font-size: ${({ theme }) => theme.typography.sizes.xl}; }
  & h2 { font-size: ${({ theme }) => theme.typography.sizes.lg}; }
  & h3, & h4 { font-size: ${({ theme }) => theme.typography.sizes.base}; }
  & strong { color: ${({ theme }) => theme.colors.text.primary}; font-weight: 600; }
  & ul, & ol { margin: 0 0 8px; padding-left: 18px; }
  & li { margin: 2px 0; }
  & li > p { margin: 0; }
  & a { color: ${({ theme }) => theme.colors.accent.primary}; }
  & code {
    font-family: monospace;
    font-size: ${({ theme }) => theme.typography.sizes.xs};
    background: ${({ theme }) => theme.colors.bg.tertiary};
    padding: 1px 4px;
    border-radius: 4px;
  }
  & blockquote {
    margin: 0 0 8px;
    padding-left: 10px;
    border-left: 3px solid ${({ theme }) => theme.colors.border.secondary};
    color: ${({ theme }) => theme.colors.text.tertiary};
  }
  & table {
    width: 100%;
    border-collapse: collapse;
    margin: 0 0 10px;
    font-size: ${({ theme }) => theme.typography.sizes.xs};
  }
  & th, & td {
    border: 1px solid ${({ theme }) => theme.colors.border.secondary};
    padding: 4px 8px;
    text-align: left;
  }
  & th {
    color: ${({ theme }) => theme.colors.text.primary};
    font-weight: 600;
    background: ${({ theme }) => theme.colors.bg.tertiary};
  }
`;

const Empty = styled.div`
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-style: italic;
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

const Sections = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const Section = styled.div`
  font-family: ${({ theme }) => theme.typography.fontFamily};
`;

const SectionLabel = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  font-weight: ${({ theme }) => theme.typography.weights.semibold};
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.accent.purple};
  margin-bottom: 6px;
`;

const SectionEmpty = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-style: italic;
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

const List = styled.ul`
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const ListItem = styled.li`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.secondary};
  line-height: 1.4;
  display: flex;
  align-items: baseline;
  gap: 8px;
`;

const QuestTitleSpan = styled.span`
  flex: 1;
  color: ${({ theme }) => theme.colors.text.primary};
`;

const QuestMetaSpan = styled.span`
  font-family: ui-monospace, Menlo, monospace;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

const ValueRow = styled.div`
  display: grid;
  grid-template-columns: 100px 1fr 60px;
  gap: 8px;
  align-items: center;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  padding: 2px 0;
`;

const ValueBarTrack = styled.div`
  height: 6px;
  background: rgba(255, 255, 255, 0.08);
  border-radius: 3px;
  overflow: hidden;
`;

const ValueBarFill = styled.div<{ $share: number }>`
  height: 100%;
  width: ${({ $share }) => Math.max(0, Math.min(1, $share)) * 100}%;
  background: linear-gradient(90deg, #268bd2, #2aa198);
  border-radius: 3px;
`;

const ValueLabelSpan = styled.span`
  color: ${({ theme }) => theme.colors.text.secondary};
  text-transform: capitalize;
`;

const ValueShareSpan = styled.span`
  font-family: ui-monospace, Menlo, monospace;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
  text-align: right;
`;

const FootMeta = styled.div`
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
  margin-top: 4px;
`;

const VALUE_LABEL_KEY: Record<ValueTag, TranslationKey> = {
  career: 'reflection.value.career',
  curiosity: 'reflection.value.curiosity',
  connect: 'reflection.value.connect',
  finance: 'reflection.value.finance',
  adventure: 'reflection.value.adventure',
};

function pct(n: number): number {
  return Math.round(Math.max(0, Math.min(1, n)) * 100);
}

function QuestDeltaList({ deltas, emptyText }: { deltas: QuestDelta[]; emptyText: string }) {
  if (deltas.length === 0) return <SectionEmpty>{emptyText}</SectionEmpty>;
  return (
    <List>
      {deltas.map((q) => (
        <ListItem key={q.id}>
          <QuestTitleSpan>{q.title}</QuestTitleSpan>
          <QuestMetaSpan>
            {pct(q.startProgress)}% → {pct(q.endProgress)}% (+{pct(q.delta)}%)
          </QuestMetaSpan>
        </ListItem>
      ))}
    </List>
  );
}

function QuestRefList({ quests, emptyText }: { quests: QuestRef[]; emptyText: string }) {
  if (quests.length === 0) return <SectionEmpty>{emptyText}</SectionEmpty>;
  return (
    <List>
      {quests.map((q) => (
        <ListItem key={q.id}>
          <QuestTitleSpan>{q.title}</QuestTitleSpan>
          {q.category && <QuestMetaSpan>{q.category}</QuestMetaSpan>}
        </ListItem>
      ))}
    </List>
  );
}

function SeasonRefList({ seasons, emptyText }: { seasons: SeasonRef[]; emptyText: string }) {
  if (seasons.length === 0) return <SectionEmpty>{emptyText}</SectionEmpty>;
  return (
    <List>
      {seasons.map((s) => (
        <ListItem key={s.id}>
          <QuestTitleSpan>{s.name}</QuestTitleSpan>
          {s.values.length > 0 && <QuestMetaSpan>{s.values.join(', ')}</QuestMetaSpan>}
        </ListItem>
      ))}
    </List>
  );
}

function ValueAlignmentView({ data }: { data: ValueAlignmentBreakdown }) {
  const { t } = useTranslation();
  const entries = (Object.entries(data.shareByValue) as [ValueTag, number][])
    .sort((a, b) => b[1] - a[1]);
  return (
    <>
      {entries.map(([tag, share]) => (
        <ValueRow key={tag}>
          <ValueLabelSpan>{t(VALUE_LABEL_KEY[tag])}</ValueLabelSpan>
          <ValueBarTrack><ValueBarFill $share={share} /></ValueBarTrack>
          <ValueShareSpan>{pct(share)}%</ValueShareSpan>
        </ValueRow>
      ))}
      <FootMeta>
        {t('reflection.report.dominant_value')}: <strong>{t(VALUE_LABEL_KEY[data.dominantValue])}</strong>
        {data.unassignedXp != null && data.unassignedXp > 0 && (
          <> · {t('reflection.report.unassigned_xp')}: {data.unassignedXp}</>
        )}
      </FootMeta>
    </>
  );
}

function ValueArcView({ data }: { data: ValueArcData }) {
  const { t } = useTranslation();
  const yearTotals = data.rows.map((r) => ({
    value: r.value,
    total: r.monthlyXp.reduce((a, b) => a + b, 0),
  }));
  const max = Math.max(1, ...yearTotals.map((r) => r.total));
  const sorted = [...yearTotals].sort((a, b) => b.total - a.total);
  return (
    <>
      {sorted.map(({ value, total }) => (
        <ValueRow key={value}>
          <ValueLabelSpan>{t(VALUE_LABEL_KEY[value])}</ValueLabelSpan>
          <ValueBarTrack><ValueBarFill $share={total / max} /></ValueBarTrack>
          <ValueShareSpan>{total} xp</ValueShareSpan>
        </ValueRow>
      ))}
      {data.unassignedXp != null && data.unassignedXp > 0 && (
        <FootMeta>
          {t('reflection.report.unassigned_xp')}: {data.unassignedXp}
        </FootMeta>
      )}
    </>
  );
}

function StructuredReportBody({ report }: { report: PeriodReport }) {
  const { t } = useTranslation();

  switch (report.period) {
    case 'day':
      return (
        <Sections>
          <Section>
            <FootMeta>
              tasks done: <strong>{report.tasksDone}</strong> ·
              habits checked: <strong>{report.habitsChecked}</strong>
              {report.averageMood != null && <> · mood: <strong>{report.averageMood}/5</strong></>}
            </FootMeta>
          </Section>
        </Sections>
      );
    case 'week':
      return (
        <Sections>
          <Section>
            <SectionLabel>{t('reflection.report.section.quest_deltas')}</SectionLabel>
            <QuestDeltaList
              deltas={report.questDeltas}
              emptyText={t('reflection.report.no_quest_deltas')}
            />
          </Section>
          <Section>
            <SectionLabel>{t('reflection.report.section.top_wins')}</SectionLabel>
            {report.topWins.length > 0 ? (
              <List>
                {report.topWins.map((w, i) => <ListItem key={i}>· {w}</ListItem>)}
              </List>
            ) : (
              <SectionEmpty>{t('reflection.report.no_top_wins')}</SectionEmpty>
            )}
          </Section>
        </Sections>
      );
    case 'month':
      return (
        <Sections>
          <Section>
            <SectionLabel>{t('reflection.report.section.quests_completed')}</SectionLabel>
            <QuestRefList
              quests={report.questsCompleted}
              emptyText={t('reflection.report.no_quests_completed')}
            />
          </Section>
          {report.seasonProgress && (
            <Section>
              <SectionLabel>{t('reflection.report.section.season_progress')}</SectionLabel>
              <FootMeta>
                {t('reflection.report.season_completion_pct', { pct: pct(report.seasonProgress.questCompletionPct) })} ·
                {' '}{t('reflection.report.season_days_elapsed_pct', { pct: pct(report.seasonProgress.daysElapsedPct) })} ·
                {' '}<strong>{t(`reflection.report.season_pace.${report.seasonProgress.pace}` as TranslationKey)}</strong>
              </FootMeta>
            </Section>
          )}
        </Sections>
      );
    case 'quarter':
      return (
        <Sections>
          <Section>
            <SectionLabel>{t('reflection.report.section.seasons_completed')}</SectionLabel>
            <SeasonRefList
              seasons={report.seasonsCompleted}
              emptyText={t('reflection.report.no_seasons_completed')}
            />
          </Section>
          <Section>
            <SectionLabel>{t('reflection.report.section.value_alignment')}</SectionLabel>
            <ValueAlignmentView data={report.valueAlignment} />
          </Section>
        </Sections>
      );
    case 'year':
      return (
        <Sections>
          <Section>
            <SectionLabel>{t('reflection.report.section.value_arc')}</SectionLabel>
            <ValueArcView data={report.valueArc} />
          </Section>
          <Section>
            <SectionLabel>{t('reflection.report.section.through_line')}</SectionLabel>
            <FootMeta>
              <strong>{t(VALUE_LABEL_KEY[report.throughLine])}</strong>
            </FootMeta>
          </Section>
        </Sections>
      );
  }
}

export function ReportCard({ report, onRegenerate }: Props) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);

  const handleRegenerate = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setBusy(true);
    try {
      await onRegenerate();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Wrap>
      <Head>
        <Icon>✦</Icon>
        <Title>{t('reflection.report.heading')}</Title>
        <RegenBtn type="button" onClick={handleRegenerate} disabled={busy}>
          {busy ? t('reflection.report.regenerating') : `↻ ${t('reflection.report.regenerate')}`}
        </RegenBtn>
      </Head>
      {report
        ? report.narrative
          ? <Body><ReactMarkdown remarkPlugins={[remarkGfm]}>{report.narrative}</ReactMarkdown></Body>
          : <StructuredReportBody report={report} />
        : <Empty>{t('reflection.report.empty')}</Empty>}
    </Wrap>
  );
}
