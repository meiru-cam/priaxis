/**
 * TaskReviewModal Component
 * Modal for reviewing task completion with AI analysis
 */

import { useState, useMemo, useCallback, useEffect } from 'react';
import styled from 'styled-components';
import { Modal, Button, Textarea } from '../../../components/ui';
import {
  ReviewContainer,
  ReviewInfoCard as TaskInfo,
  ReviewInfoTitle as TaskName,
  ReviewInfoDescription as TaskDescription,
  MetricGroup,
  MetricLabel,
  SatisfactionGroup,
  SatisfactionButtons,
  SatisfactionButton,
  ReviewButtonRow as ButtonRow,
  AnalyzingContainer,
  AnalyzingIcon,
  AnalyzingText,
  AnalyzingProgressBar as ProgressBar,
  AnalyzingProgressFill as ProgressFill,
  ResultContainer,
  ResultSection,
  ResultTitle,
  ResultText,
  ResultList,
  AffirmationBox,
} from '../../../components/review';
import { analyzeTaskCompletion } from '../../../services/ai-analysis';
import type { CompletionReviewOutput } from '../../../lib/ai/prompts/common';
import type { CustomTask, ReviewDetails } from '../../../types/task';
import { useTranslation } from '../../../lib/i18n/useTranslation';
import { useGameStore } from '../../../stores';
import { selectBeliefSystem } from '../../../stores/selectors';
import { useReviewPhases } from '../../../hooks/useReviewPhases';

interface TaskReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (review: TaskReviewData) => void;
  task: CustomTask | null;
}

export interface TaskReviewData {
  taskId: string;
  review: string;
  actualTime?: number;
  actualEnergy?: number;
  satisfaction?: number;
  reviewDetails?: ReviewDetails;
}

// ==================== Modal-specific styles ====================

const DepthToggle = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  align-self: flex-end;
`;

const DepthPill = styled.button<{ $active: boolean }>`
  border: 1px solid ${({ $active, theme }) =>
    $active ? theme.colors.accent.purple : theme.colors.border.secondary};
  background: ${({ $active, theme }) =>
    $active ? theme.colors.card.purple.bg : 'transparent'};
  color: ${({ $active, theme }) =>
    $active ? theme.colors.text.primary : theme.colors.text.tertiary};
  border-radius: 12px;
  padding: 3px 10px;
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  cursor: pointer;
  transition: all 0.15s ease;
`;

export function TaskReviewModal({
  isOpen,
  onClose,
  onSubmit,
  task,
}: TaskReviewModalProps) {
  const { t, language } = useTranslation();
  const [review, setReview] = useState('');
  const [satisfaction, setSatisfaction] = useState<number>(5);
  const [analysisMode, setAnalysisMode] = useState<'quick' | 'detailed'>('quick');
  const [showDetail, setShowDetail] = useState(false);
  const beliefSystem = useGameStore(selectBeliefSystem);

  const satisfactionLevels = [
    { level: 1, emoji: '😫', label: t('review.satisfaction.tired') },
    { level: 2, emoji: '😐', label: t('review.satisfaction.ok') },
    { level: 3, emoji: '😊', label: t('review.satisfaction.good') },
    { level: 4, emoji: '😄', label: t('review.satisfaction.great') },
    { level: 5, emoji: '🤩', label: t('review.satisfaction.perfect') },
  ];

  const analyzingSteps = useMemo(() => [
    { text: t('review.step.analyzing'), progress: 20 },
    { text: t('review.step.patterns'), progress: 40 },
    { text: t('review.step.emotions'), progress: 60 },
    { text: t('review.step.suggestions'), progress: 80 },
    { text: t('review.step.done'), progress: 100 },
  ], [t]);

  const {
    phase,
    currentStep,
    analysisResult,
    runAnalysis,
    reset: resetPhases,
  } = useReviewPhases<CompletionReviewOutput>({
    steps: analyzingSteps,
    stepDelayMs: 500,
  });

  const resetForm = useCallback(() => {
    setReview('');
    setSatisfaction(5);
    resetPhases();
  }, [resetPhases]);

  // Reset on close so a subsequent review session for a different task
  // doesn't inherit the previous review text. Matches QuestReviewModal's
  // pattern. The handleClose path also resets, but this effect catches cases
  // where the parent force-closes via `isOpen={false}` without going through
  // handleClose.
  useEffect(() => {
    if (!isOpen) resetForm();
  }, [isOpen, resetForm]);

  const handleSubmit = async () => {
    if (!task) return;

    const normalizedReview = review.trim();

    onSubmit({
      taskId: task.id,
      review: normalizedReview,
      satisfaction,
      reviewDetails: {
        note: normalizedReview || undefined,
      },
    });

    await runAnalysis(async () => {
      const result = await analyzeTaskCompletion({
        taskName: task.name,
        taskDescription: task.description,
        review: normalizedReview,
        satisfaction,
        taskType: task.taskType,
        analysisMode,
        beliefSystem: {
          mode: beliefSystem.mode,
          profileBeliefs: beliefSystem.profileBeliefs,
        },
        language: language as 'zh' | 'en',
      });
      return result.success && result.analysis ? result.analysis : null;
    });
  };

  const handleSkip = () => {
    if (!task) return;

    onSubmit({
      taskId: task.id,
      review: '',
      satisfaction: 5,
      reviewDetails: undefined,
    });

    resetForm();
    onClose();
  };

  const handleClose = useCallback(() => {
    resetForm();
    onClose();
  }, [resetForm, onClose]);

  if (!task) return null;

  // Render based on phase
  const renderContent = () => {
    switch (phase) {
      case 'analyzing':
        return (
          <AnalyzingContainer>
            <AnalyzingIcon>🤖</AnalyzingIcon>
            <AnalyzingText>{currentStep?.text}</AnalyzingText>
            <ProgressBar>
              <ProgressFill $progress={currentStep?.progress || 0} />
            </ProgressBar>
          </AnalyzingContainer>
        );

      case 'result':
        return (
          <ResultContainer>
            <TaskInfo>
              <TaskName>✅ {task.name}</TaskName>
              <TaskDescription>{t('review.task_archived')}</TaskDescription>
            </TaskInfo>

            {analysisResult && (
              <>
                <AffirmationBox data-testid="review-affirmation">
                  ✨ {analysisResult.affirmation}
                </AffirmationBox>

                {analysisResult.attributeGains.length > 0 && (
                  <ResultSection>
                    <ResultTitle>{t('review.attribute_gains')}</ResultTitle>
                    <ResultList>
                      {analysisResult.attributeGains.map((g, i) => (
                        <li key={i} data-testid="attribute-gain"><strong>{g.attribute}</strong>: {g.reason}</li>
                      ))}
                    </ResultList>
                  </ResultSection>
                )}

                {analysisResult.skillProgress.length > 0 && (
                  <ResultSection>
                    <ResultTitle>{t('review.skill_progress')}</ResultTitle>
                    <ResultList>
                      {analysisResult.skillProgress.map((s, i) => (
                        <li key={i}><strong>{s.skill}</strong>: {s.reason}</li>
                      ))}
                    </ResultList>
                  </ResultSection>
                )}

                <Button variant="ghost" size="sm" data-testid="review-detail-toggle" onClick={() => setShowDetail(!showDetail)}>
                  {showDetail ? t('review.hide_details') : t('review.show_details')}
                </Button>

                {showDetail && (
                  <>
                    <ResultSection>
                      <ResultTitle>{t('review.analysis_summary')}</ResultTitle>
                      <ResultText>{analysisResult.summary}</ResultText>
                    </ResultSection>

                    {analysisResult.insights.length > 0 && (
                      <ResultSection>
                        <ResultTitle>{t('review.result_insights')}</ResultTitle>
                        <ResultList>
                          {analysisResult.insights.map((insight, i) => (
                            <li key={i}>{insight}</li>
                          ))}
                        </ResultList>
                      </ResultSection>
                    )}

                    {analysisResult.growthSuggestions.length > 0 && (
                      <ResultSection>
                        <ResultTitle>{t('review.growth_suggestions')}</ResultTitle>
                        <ResultList>
                          {analysisResult.growthSuggestions.map((s, i) => (
                            <li key={i}>{s}</li>
                          ))}
                        </ResultList>
                      </ResultSection>
                    )}
                  </>
                )}
              </>
            )}

            <ButtonRow>
              <Button onClick={handleClose}>{t('review.done_btn')}</Button>
            </ButtonRow>
          </ResultContainer>
        );

      default: // review phase
        return (
          <ReviewContainer>
            <TaskInfo>
              <TaskName>{task.name}</TaskName>
              {task.description && <TaskDescription>{task.description}</TaskDescription>}
              <DepthToggle>
                <DepthPill
                  type="button"
                  $active={analysisMode === 'quick'}
                  onClick={() => setAnalysisMode('quick')}
                >
                  {t('review.mode_quick')}
                </DepthPill>
                <DepthPill
                  type="button"
                  $active={analysisMode === 'detailed'}
                  onClick={() => setAnalysisMode('detailed')}
                >
                  {t('review.mode_detailed')}
                </DepthPill>
              </DepthToggle>
            </TaskInfo>

            <SatisfactionGroup>
              <MetricLabel>{t('review.satisfaction')}</MetricLabel>
              <SatisfactionButtons>
                {satisfactionLevels.map((level) => (
                  <SatisfactionButton
                    key={level.level}
                    $selected={satisfaction === level.level}
                    onClick={() => setSatisfaction(level.level)}
                    type="button"
                  >
                    <span>{level.emoji}</span>
                    <span>{level.label}</span>
                  </SatisfactionButton>
                ))}
              </SatisfactionButtons>
            </SatisfactionGroup>

            <MetricGroup>
              <MetricLabel htmlFor="review-text">{t('review.comment_label')}</MetricLabel>
              <Textarea
                id="review-text"
                name="review"
                value={review}
                onChange={(e) => setReview(e.target.value)}
                placeholder={t('review.comment_placeholder')}
                minRows={3}
              />
            </MetricGroup>

            <ButtonRow>
              <Button type="button" variant="secondary" onClick={handleSkip}>
                {t('review.skip_btn')}
              </Button>
              <Button onClick={handleSubmit}>
                {t('review.submit_btn')}
              </Button>
            </ButtonRow>
          </ReviewContainer>
        );
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={phase === 'analyzing' ? () => { } : handleClose}
      title={
        phase === 'analyzing'
          ? t('review.title_analyzing')
          : phase === 'result'
            ? t('review.title_complete')
            : t('review.title_task_done')
      }
      subtitle={
        phase === 'analyzing'
          ? t('review.subtitle_waiting')
          : phase === 'result'
            ? undefined
            : t('review.subtitle_record')
      }
      size="sm"
    >
      {renderContent()}
    </Modal>
  );
}

export default TaskReviewModal;
