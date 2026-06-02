/**
 * KnowledgePanel — right-rail panel on the Forecast page hosting the
 * Knowledge Graph browser organised into three collapsible sections
 * (Values / Goals / Patterns), the KG review queue, and the synthesize button.
 */

import { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import { useKGStore } from '../../stores';
import { BRIDGE_URL, bridgeHeaders } from '../../lib/bridge';
import { useTranslation } from '../../lib/i18n/useTranslation';
import type { TranslationKey } from '../../lib/i18n/translations';
import type { KGNode } from '../../lib/kg/types';
import { KGReviewPanel } from '../kg';

// ---------------------------------------------------------------------------
// Panel wrapper
// ---------------------------------------------------------------------------

const Panel = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0;
  background: ${({ theme }) => theme.colors.bg.secondary};
  border: 1px solid ${({ theme }) => theme.colors.border.secondary};
  border-radius: ${({ theme }) => theme.borderRadius.md};
  padding: 16px;
`;

// ---------------------------------------------------------------------------
// Section structures
// ---------------------------------------------------------------------------

const SectionContainer = styled.div`
  display: flex;
  flex-direction: column;
`;

const SectionHeader = styled.button`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 0;
  cursor: pointer;
  border: none;
  background: transparent;
  width: 100%;
  text-align: left;
  font-family: ${({ theme }) => theme.typography.fontFamily};

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accent.purple};
    outline-offset: 2px;
    border-radius: ${({ theme }) => theme.borderRadius.sm};
  }
`;

const Chevron = styled.span<{ $open: boolean }>`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.tertiary};
  transition: transform 0.2s;
  transform: rotate(${({ $open }) => ($open ? '90deg' : '0deg')});
  display: inline-block;
  line-height: 1;
`;

const SectionTitle = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: ${({ theme }) => theme.typography.weights.semibold};
  color: ${({ theme }) => theme.colors.text.primary};
`;

const CountBadge = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
  margin-left: auto;
`;

const SectionBody = styled.div`
  padding-left: 8px;
  border-left: 2px solid ${({ theme }) => theme.colors.border.secondary};
  margin: 4px 0 12px 8px;
  display: flex;
  flex-direction: column;
  gap: 0;
`;

// ---------------------------------------------------------------------------
// Node row
// ---------------------------------------------------------------------------

const NodeRowWrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 0;
`;

const NodeLabel = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: ${({ theme }) => theme.typography.weights.medium};
  color: ${({ theme }) => theme.colors.text.primary};
`;

const NodeDescription = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.secondary};
`;

const NodeLinkedNote = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

const EmptyText = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
  padding: 8px 0;
`;

// ---------------------------------------------------------------------------
// Synthesize button (ghost style)
// ---------------------------------------------------------------------------

const SynthesizeButton = styled.button<{ $loading: boolean }>`
  display: block;
  width: 100%;
  margin-top: 12px;
  padding: 8px 16px;
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: ${({ theme }) => theme.typography.weights.medium};
  background: transparent;
  color: ${({ theme }) => theme.colors.accent.purple};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: ${({ theme }) => theme.borderRadius.md};
  cursor: ${({ $loading }) => ($loading ? 'not-allowed' : 'pointer')};
  opacity: ${({ $loading }) => ($loading ? 0.6 : 1)};
  transition: background 0.15s, opacity 0.15s;
  text-align: center;

  &:hover:not(:disabled) {
    background: ${({ theme }) => theme.colors.bg.tertiary};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accent.purple};
    outline-offset: 2px;
  }
`;

const SynthNotice = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
  margin-top: 4px;
  text-align: center;
`;

const LastSynthesized = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
  margin-top: 4px;
  text-align: center;
`;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString();
}

interface NodeRowProps {
  node: KGNode;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  showLinked?: boolean;
}

function NodeRow({ node, t, showLinked }: NodeRowProps) {
  const linkedEntityLabel = t(
    node.linkedEntities?.length === 1 ? 'forecast.kg.entity_singular' : 'forecast.kg.entity_plural',
  );

  return (
    <NodeRowWrapper>
      <NodeLabel>{node.label}</NodeLabel>
      {node.description && <NodeDescription>{node.description}</NodeDescription>}
      {showLinked && node.linkedEntities && node.linkedEntities.length > 0 && (
        <NodeLinkedNote>
          {t('forecast.kg.observed_across', { n: node.linkedEntities.length, entity: linkedEntityLabel })}
        </NodeLinkedNote>
      )}
    </NodeRowWrapper>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function KnowledgePanel() {
  const { t } = useTranslation();
  const nodes = useKGStore((s) => s.nodes);
  const lastSynthesis = useKGStore((s) => s.lastSynthesis);

  // Derived node lists
  const valueNodes = nodes.filter((n) => n.type === 'value' && n.status === 'confirmed');
  const goalNodes = nodes.filter((n) => n.type === 'goal');
  const patternNodes = nodes.filter((n) => n.type === 'pattern');

  const proposedValues = nodes.filter((n) => n.type === 'value' && n.status === 'proposed');
  const proposedGoals = nodes.filter((n) => n.type === 'goal' && n.status === 'proposed');
  const proposedPatterns = nodes.filter((n) => n.type === 'pattern' && n.status === 'proposed');

  // Section open states
  const [valuesOpen, setValuesOpen] = useState(true);
  const [goalsOpen, setGoalsOpen] = useState(true);
  const [patternsOpen, setPatternsOpen] = useState(true);

  // Auto-expand on first mount when proposals are pending
  const didAutoExpandRef = useRef(false);
  useEffect(() => {
    if (didAutoExpandRef.current) return;
    const hasPending =
      proposedValues.length > 0 ||
      proposedGoals.length > 0 ||
      proposedPatterns.length > 0;
    if (hasPending) {
      setValuesOpen(true);
      setGoalsOpen(true);
      setPatternsOpen(true);
      didAutoExpandRef.current = true;
    }
  }, [proposedValues.length, proposedGoals.length, proposedPatterns.length]);

  // Synthesize
  const [synthesizing, setSynthesizing] = useState(false);
  const [synthNotice, setSynthNotice] = useState<string | null>(null);

  const handleSynthesize = async () => {
    setSynthesizing(true);
    setSynthNotice(null);
    try {
      const res = await fetch(`${BRIDGE_URL}/api/game/kg/synthesize`, {
        method: 'POST',
        headers: bridgeHeaders(),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { proposed?: KGNode[]; degraded?: boolean };
      if (data.degraded || !data.proposed || data.proposed.length === 0) {
        setSynthNotice(t('forecast.kg.synthesis_unavailable'));
      } else {
        useKGStore.getState().bulkAddNodes(data.proposed);
        useKGStore.getState().setLastSynthesis(new Date().toISOString());
      }
    } catch {
      setSynthNotice(t('forecast.kg.synthesis_unavailable'));
    } finally {
      setSynthesizing(false);
    }
  };

  return (
    <Panel>
      {/* Values section */}
      <SectionContainer>
        <SectionHeader
          type="button"
          aria-expanded={valuesOpen}
          onClick={() => setValuesOpen((v) => !v)}
        >
          <Chevron $open={valuesOpen}>▶</Chevron>
          <SectionTitle>{t('forecast.kg.values')}</SectionTitle>
          <CountBadge>{valueNodes.length}</CountBadge>
        </SectionHeader>
        {valuesOpen && (
          <SectionBody>
            {valueNodes.map((node) => (
              <NodeRow key={node.id} node={node} t={t} />
            ))}
            {proposedValues.length > 0 && <KGReviewPanel filterType="value" />}
            {valueNodes.length === 0 && proposedValues.length === 0 && (
              <EmptyText>{t('forecast.kg.empty_values')}</EmptyText>
            )}
          </SectionBody>
        )}
      </SectionContainer>

      {/* Goals section */}
      <SectionContainer>
        <SectionHeader
          type="button"
          aria-expanded={goalsOpen}
          onClick={() => setGoalsOpen((v) => !v)}
        >
          <Chevron $open={goalsOpen}>▶</Chevron>
          <SectionTitle>{t('forecast.kg.goals')}</SectionTitle>
          <CountBadge>{goalNodes.filter((n) => n.status === 'confirmed').length}</CountBadge>
        </SectionHeader>
        {goalsOpen && (
          <SectionBody>
            {goalNodes
              .filter((n) => n.status === 'confirmed')
              .map((node) => (
                <NodeRow key={node.id} node={node} t={t} />
              ))}
            {proposedGoals.length > 0 && <KGReviewPanel filterType="goal" />}
            {goalNodes.filter((n) => n.status === 'confirmed').length === 0 &&
              proposedGoals.length === 0 && (
                <EmptyText>{t('forecast.kg.empty_goals')}</EmptyText>
              )}
          </SectionBody>
        )}
      </SectionContainer>

      {/* Patterns section */}
      <SectionContainer>
        <SectionHeader
          type="button"
          aria-expanded={patternsOpen}
          onClick={() => setPatternsOpen((v) => !v)}
        >
          <Chevron $open={patternsOpen}>▶</Chevron>
          <SectionTitle>{t('forecast.kg.patterns')}</SectionTitle>
          <CountBadge>{patternNodes.filter((n) => n.status === 'confirmed').length}</CountBadge>
        </SectionHeader>
        {patternsOpen && (
          <SectionBody>
            {patternNodes
              .filter((n) => n.status === 'confirmed')
              .map((node) => (
                <NodeRow key={node.id} node={node} t={t} showLinked />
              ))}
            {proposedPatterns.length > 0 && <KGReviewPanel filterType="pattern" />}
            {patternNodes.filter((n) => n.status === 'confirmed').length === 0 &&
              proposedPatterns.length === 0 && (
                <EmptyText>{t('forecast.kg.empty_patterns')}</EmptyText>
              )}
          </SectionBody>
        )}
      </SectionContainer>

      {/* Synthesize button */}
      <SynthesizeButton
        type="button"
        $loading={synthesizing}
        disabled={synthesizing}
        onClick={() => { void handleSynthesize(); }}
      >
        {synthesizing ? t('forecast.kg.synthesizing') : t('forecast.kg.synthesize')}
      </SynthesizeButton>
      {synthNotice && <SynthNotice>{synthNotice}</SynthNotice>}
      {lastSynthesis && (
        <LastSynthesized>{t('forecast.kg.last_synthesized', { date: fmtDate(lastSynthesis) })}</LastSynthesized>
      )}
    </Panel>
  );
}
