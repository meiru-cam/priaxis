/**
 * ForecastDetailModal — full content for a single Forecast.
 *
 * Card view is intentionally sparse (question + P + 1-line rationale).
 * Everything else lives here: full rationale, evidence, linked entities,
 * and the "key action" swing analysis with explicit if-you-do / if-you-skip
 * framing at the same horizon.
 */

import { useEffect, useState } from 'react';
import styled from 'styled-components';
import { Modal } from '../../components/ui';
import { useTranslation } from '../../lib/i18n/useTranslation';
import { useKGStore } from '../../stores';
import type { Forecast } from '../../types/forecast';

interface Props {
  forecast: Forecast | null;
  isOpen: boolean;
  onClose: () => void;
  onUserEstimateChange?: (forecastId: string, userEstimate: number) => Promise<void> | void;
  onResolveForecast?: (forecastId: string, actualOutcome: boolean) => Promise<void> | void;
}

const Body = styled.div`
  display: flex;
  flex-direction: column;
  gap: 18px;
`;

const StatsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
`;

const StatCell = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px 12px;
  background: ${({ theme }) => theme.colors.bg.tertiary};
  border-radius: 8px;
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
`;

const StatLabel = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

const StatValue = styled.div`
  font-family: ${({ theme }) => theme.typography.fontFamilyDisplay};
  font-size: ${({ theme }) => theme.typography.sizes.xl};
  color: ${({ theme }) => theme.colors.text.primary};
`;

const EstimatePanel = styled.section`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  background: ${({ theme }) => theme.colors.bg.tertiary};
  border-radius: 8px;
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
`;

const EstimateHeader = styled.div`
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: baseline;
`;

const EstimateValue = styled.span`
  font-family: ${({ theme }) => theme.typography.fontFamilyDisplay};
  font-size: ${({ theme }) => theme.typography.sizes.xl};
  color: ${({ theme }) => theme.colors.text.primary};
`;

const EstimateSlider = styled.input`
  width: 100%;
  accent-color: ${({ theme }) => theme.colors.accent.purple};
`;

const EstimateHint = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
  line-height: 1.4;
`;

const EstimateActions = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
`;

const SaveButton = styled.button`
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  background: ${({ theme }) => theme.colors.bg.card};
  color: ${({ theme }) => theme.colors.accent.purple};
  border-radius: ${({ theme }) => theme.borderRadius.md};
  padding: 6px 10px;
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  cursor: pointer;

  &:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accent.purple};
    outline-offset: 2px;
  }
`;

const SaveStatus = styled.span<{ $tone: 'ok' | 'error' }>`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme, $tone }) =>
    $tone === 'ok' ? theme.colors.semantic.success : theme.colors.semantic.danger};
`;

const ResolvePanel = styled.section`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  background: ${({ theme }) => theme.colors.bg.tertiary};
  border-radius: 8px;
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
`;

const ResolveButtons = styled.div`
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
`;

const ResolveButton = styled.button<{ $tone: 'yes' | 'no' }>`
  border: 1px solid
    ${({ theme, $tone }) =>
      $tone === 'yes' ? theme.colors.semantic.success : theme.colors.semantic.danger};
  background: transparent;
  color: ${({ theme, $tone }) =>
    $tone === 'yes' ? theme.colors.semantic.success : theme.colors.semantic.danger};
  border-radius: ${({ theme }) => theme.borderRadius.md};
  padding: 6px 10px;
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  cursor: pointer;

  &:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accent.purple};
    outline-offset: 2px;
  }
`;

const Section = styled.section`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const SectionTitle = styled.h4`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

const Rationale = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  line-height: 1.55;
  color: ${({ theme }) => theme.colors.text.primary};
`;

const Question = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.sizes.base};
  line-height: 1.4;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.text.primary};
`;

const EvidenceList = styled.ul`
  margin: 0;
  padding-left: 1.2em;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  line-height: 1.5;
  color: ${({ theme }) => theme.colors.text.secondary};
`;

const Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
`;

const Chip = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  padding: 3px 10px;
  border-radius: 999px;
  background: ${({ theme }) => theme.colors.bg.tertiary};
  color: ${({ theme }) => theme.colors.text.secondary};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
`;

const PatternNote = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
  font-style: italic;
`;

const PatternItem = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 10px;
  background: ${({ theme }) => theme.colors.bg.tertiary};
  border-radius: 6px;
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
`;

const PatternLabel = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: ${({ theme }) => theme.typography.weights.medium};
  color: ${({ theme }) => theme.colors.text.primary};
`;

const PatternDescription = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.secondary};
`;

const PatternObserved = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
  font-style: italic;
`;

const SwingPanel = styled.section`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px;
  background: ${({ theme }) => theme.colors.bg.tertiary};
  border-radius: 10px;
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
`;

const SwingTitle = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

const SwingActionDescription = styled.div`
  font-family: ${({ theme }) => theme.typography.fontFamilyDisplay};
  font-size: ${({ theme }) => theme.typography.sizes.base};
  line-height: 1.45;
  color: ${({ theme }) => theme.colors.text.primary};
`;

const SwingRow = styled.div<{ $tone: 'good' | 'bad' }>`
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ $tone, theme }) =>
    $tone === 'good' ? theme.colors.semantic.success : theme.colors.status.warning.text};
`;

const SwingArrow = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.xl};
  line-height: 1;
`;

const SwingDelta = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.secondary};
  font-style: italic;
`;

function pct(n: number): string {
  return `${Math.round(n * 100)}%`;
}

export function ForecastDetailModal({
  forecast,
  isOpen,
  onClose,
  onUserEstimateChange,
  onResolveForecast,
}: Props) {
  const { t } = useTranslation();
  const kgNodes = useKGStore((s) => s.nodes);
  const [draftEstimate, setDraftEstimate] = useState(50);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [resolveStatus, setResolveStatus] = useState<'idle' | 'saving' | 'error'>('idle');

  useEffect(() => {
    if (!forecast) return;
    setDraftEstimate(Math.round((forecast.userEstimate ?? forecast.probability) * 100));
    setSaveStatus('idle');
    setResolveStatus('idle');
  }, [forecast]);

  if (!forecast) return null;

  const horizonDate = forecast.horizon?.until?.slice(0, 10) ?? '';
  const horizonDays = forecast.horizon?.days ?? 0;
  const savedEstimatePct =
    typeof forecast.userEstimate === 'number' ? Math.round(forecast.userEstimate * 100) : null;
  const draftProbability = draftEstimate / 100;
  const estimateDirty = savedEstimatePct !== draftEstimate;
  const isResolved = !!forecast.resolvedAt && typeof forecast.actualOutcome === 'boolean';

  const patternLinks = (forecast.linkedEntities ?? []).filter((e) => e.kind === 'pattern');
  const resolvedPatterns = patternLinks.map((e) => ({
    link: e,
    node: kgNodes.find((n) => n.id === e.id) ?? null,
  }));

  const handleSaveEstimate = async () => {
    if (!onUserEstimateChange) return;
    setSaveStatus('saving');
    try {
      await onUserEstimateChange(forecast.id, draftProbability);
      setSaveStatus('saved');
    } catch {
      setSaveStatus('error');
    }
  };

  const handleResolve = async (actualOutcome: boolean) => {
    if (!onResolveForecast) return;
    setResolveStatus('saving');
    try {
      await onResolveForecast(forecast.id, actualOutcome);
      setResolveStatus('idle');
    } catch {
      setResolveStatus('error');
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      width="min(760px, calc(100vw - 40px))"
      title={t('forecast.detail.title')}
    >
      <Body>
        <Section>
          <SectionTitle>{t('forecast.detail.question')}</SectionTitle>
          <Question>{forecast.question}</Question>
        </Section>

        <StatsGrid>
          <StatCell>
            <StatLabel>{t('forecast.detail.agent_estimate')}</StatLabel>
            <StatValue>{pct(forecast.probability)}</StatValue>
          </StatCell>
          <StatCell>
            <StatLabel>{t('forecast.detail.my_estimate')}</StatLabel>
            <StatValue>{savedEstimatePct === null ? '—' : `${savedEstimatePct}%`}</StatValue>
          </StatCell>
          <StatCell>
            <StatLabel>{t('forecast.detail.horizon')}</StatLabel>
            <StatValue>
              {horizonDate} ({horizonDays}d)
            </StatValue>
          </StatCell>
          <StatCell>
            <StatLabel>{t('forecast.detail.type')}</StatLabel>
            <StatValue>{forecast.type}</StatValue>
          </StatCell>
        </StatsGrid>

        <EstimatePanel>
          <EstimateHeader>
            <StatLabel>{t('forecast.detail.my_estimate')}</StatLabel>
            <EstimateValue>{draftEstimate}%</EstimateValue>
          </EstimateHeader>
          <EstimateSlider
            type="range"
            min="0"
            max="100"
            step="1"
            value={draftEstimate}
            aria-label={t('forecast.detail.my_estimate')}
            onChange={(event) => {
              setDraftEstimate(Number(event.currentTarget.value));
              setSaveStatus('idle');
            }}
          />
          <EstimateHint>{t('forecast.detail.my_estimate_hint')}</EstimateHint>
          <EstimateActions>
            <SaveButton
              type="button"
              disabled={!onUserEstimateChange || saveStatus === 'saving' || !estimateDirty}
              onClick={() => { void handleSaveEstimate(); }}
            >
              {t('forecast.detail.save_estimate')}
            </SaveButton>
            {saveStatus === 'saved' && (
              <SaveStatus $tone="ok">{t('forecast.detail.estimate_saved')}</SaveStatus>
            )}
            {saveStatus === 'error' && (
              <SaveStatus $tone="error">{t('forecast.detail.estimate_error')}</SaveStatus>
            )}
          </EstimateActions>
        </EstimatePanel>

        <ResolvePanel>
          <SectionTitle>{t('forecast.detail.resolve_title')}</SectionTitle>
          <EstimateHint>{t('forecast.detail.resolve_hint')}</EstimateHint>
          {isResolved ? (
            <SaveStatus $tone="ok">
              {forecast.actualOutcome
                ? t('forecast.detail.resolved_yes')
                : t('forecast.detail.resolved_no')}
            </SaveStatus>
          ) : (
            <ResolveButtons>
              <ResolveButton
                type="button"
                $tone="yes"
                disabled={!onResolveForecast || resolveStatus === 'saving'}
                onClick={() => { void handleResolve(true); }}
              >
                {t('forecast.detail.resolve_yes')}
              </ResolveButton>
              <ResolveButton
                type="button"
                $tone="no"
                disabled={!onResolveForecast || resolveStatus === 'saving'}
                onClick={() => { void handleResolve(false); }}
              >
                {t('forecast.detail.resolve_no')}
              </ResolveButton>
              {resolveStatus === 'error' && (
                <SaveStatus $tone="error">{t('forecast.detail.estimate_error')}</SaveStatus>
              )}
            </ResolveButtons>
          )}
        </ResolvePanel>

        {forecast.rationale && (
          <Section>
            <SectionTitle>{t('forecast.detail.rationale')}</SectionTitle>
            <Rationale>{forecast.rationale}</Rationale>
          </Section>
        )}

        {forecast.evidence && forecast.evidence.length > 0 && (
          <Section>
            <SectionTitle>{t('forecast.detail.evidence')}</SectionTitle>
            <EvidenceList>
              {forecast.evidence.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </EvidenceList>
          </Section>
        )}

        {forecast.linkedEntities && forecast.linkedEntities.length > 0 && (
          <Section>
            <SectionTitle>{t('forecast.detail.linked')}</SectionTitle>
            <Chips>
              {forecast.linkedEntities.map((e) => (
                <Chip key={`${e.kind}:${e.id}`}>
                  {e.kind}: {e.name}
                </Chip>
              ))}
            </Chips>
          </Section>
        )}

        {resolvedPatterns.length > 0 && (
          <Section>
            <SectionTitle>{t('forecast.detail.patterns_title')}</SectionTitle>
            <PatternNote>{t('forecast.detail.patterns_note')}</PatternNote>
            {resolvedPatterns.map((rp) => {
              const label = rp.node?.label ?? rp.link.name;
              const description = rp.node?.description;
              const observedN = rp.node
                ? (rp.node.linkedEntities.length > 0
                    ? rp.node.linkedEntities.length
                    : rp.node.tags.length)
                : 0;
              return (
                <PatternItem key={rp.link.id}>
                  <PatternLabel>{label}</PatternLabel>
                  {description && <PatternDescription>{description}</PatternDescription>}
                  {observedN > 0 && (
                    <PatternObserved>
                      {t('forecast.detail.patterns_observed', { n: observedN })}
                    </PatternObserved>
                  )}
                </PatternItem>
              );
            })}
          </Section>
        )}

        {forecast.swingAction && (
          <SwingPanel>
            <SwingTitle>{t('forecast.detail.key_action')}</SwingTitle>
            <SwingActionDescription>{forecast.swingAction.description}</SwingActionDescription>
            <SwingRow $tone="good">
              <SwingArrow>↑</SwingArrow>
              <span>
                {t('forecast.detail.if_you_do', {
                  p: Math.round(forecast.swingAction.pIfDone * 100),
                  date: horizonDate,
                })}
              </span>
            </SwingRow>
            <SwingRow $tone="bad">
              <SwingArrow>↓</SwingArrow>
              <span>
                {t('forecast.detail.if_you_skip', {
                  p: Math.round(forecast.swingAction.pIfNotDone * 100),
                  date: horizonDate,
                })}
              </span>
            </SwingRow>
            <SwingDelta>
              {t('forecast.detail.difference_pp', {
                delta: Math.round((forecast.swingAction.pIfDone - forecast.swingAction.pIfNotDone) * 100),
              })}
            </SwingDelta>
          </SwingPanel>
        )}
      </Body>
    </Modal>
  );
}
