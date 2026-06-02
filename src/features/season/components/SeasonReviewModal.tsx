import { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, Button, Textarea, ListInput } from '../../../components/ui';
import {
  ReviewContainer,
  ReviewInfoCard as SeasonInfo,
  ReviewInfoTitle as SeasonTitle,
  ReviewInfoMeta as SeasonMeta,
  ReviewMetaItem as MetaItem,
  MetricLabel,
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
import { useTranslation } from '../../../lib/i18n/useTranslation';
import { analyzeCompletion } from '../../../services/ai-analysis';
import type { CompletionReviewOutput } from '../../../services/ai-analysis';
import type { ReviewDetails, Season } from '../../../types/task';
import { useReviewPhases } from '../../../hooks/useReviewPhases';

export interface SeasonReviewData {
  seasonId: string;
  review: string;
  satisfaction: number;
  reviewDetails?: ReviewDetails;
}

interface SeasonReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: SeasonReviewData) => void;
  season: Season | null;
}

export function SeasonReviewModal({
  isOpen,
  onClose,
  onSubmit,
  season,
}: SeasonReviewModalProps) {
  const { t } = useTranslation();
  const [review, setReview] = useState('');
  const [satisfaction, setSatisfaction] = useState<number>(5);
  const [completedChallenges, setCompletedChallenges] = useState<string[]>(['']);
  const [whatWentWellItems, setWhatWentWellItems] = useState<string[]>(['']);
  const [whatCouldImproveItems, setWhatCouldImproveItems] = useState<string[]>(['']);
  const [adjustmentPlan, setAdjustmentPlan] = useState('');

  const analyzingSteps = useMemo(() => [
    { text: t('chapter.review.analyzing_step_1'), progress: 25 },
    { text: t('chapter.review.analyzing_step_2'), progress: 50 },
    { text: t('chapter.review.analyzing_step_3'), progress: 75 },
    { text: t('chapter.review.analyzing_step_4'), progress: 100 },
  ], [t]);

  const {
    phase,
    currentStep,
    analysisResult,
    runAnalysis,
    reset: resetPhases,
  } = useReviewPhases<CompletionReviewOutput>({
    steps: analyzingSteps,
    stepDelayMs: 220,
  });

  const seasonStats = useMemo(() => {
    if (!season) return { duration: 0, total: 0, completed: 0 };
    const startDate = season.startDate ? new Date(season.startDate) : new Date(season.createdAt);
    const endDate = season.completedAt ? new Date(season.completedAt) : new Date();
    const duration = Math.max(1, Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)));
    return { duration, total: 0, completed: 0 };
  }, [season]);

  const resetForm = useCallback(() => {
    setReview('');
    setSatisfaction(5);
    setCompletedChallenges(['']);
    setWhatWentWellItems(['']);
    setWhatCouldImproveItems(['']);
    setAdjustmentPlan('');
    resetPhases();
  }, [resetPhases]);

  useEffect(() => {
    if (!isOpen) resetForm();
  }, [isOpen, resetForm]);

  const handleSubmit = useCallback(async () => {
    if (!season) return;
    const normalizedReview = review.trim();
    const normalizedChallenges = completedChallenges.map((item) => item.trim()).filter(Boolean);
    const normalizedWentWell = whatWentWellItems.map((item) => item.trim()).filter(Boolean);
    const normalizedCouldImprove = whatCouldImproveItems.map((item) => item.trim()).filter(Boolean);
    const normalizedAdjustmentPlan = adjustmentPlan.trim();

    onSubmit({
      seasonId: season.id,
      review: normalizedReview,
      satisfaction,
      reviewDetails: {
        completedChallenges: normalizedChallenges,
        whatWentWell: normalizedWentWell,
        whatCouldImprove: normalizedCouldImprove,
        adjustmentPlan: normalizedAdjustmentPlan || undefined,
        note: normalizedReview || undefined,
      },
    });

    await runAnalysis(async () => {
      const result = await analyzeCompletion({
        level: 'season',
        entityName: season.name,
        entityDescription: season.description,
        userReview: normalizedReview,
        satisfaction,
        language: 'en',
        childSummary: '',
        linkedGoals: season.description,
      });
      return result.success && result.analysis ? result.analysis : null;
    });
  }, [
    adjustmentPlan,
    completedChallenges,
    onSubmit,
    review,
    runAnalysis,
    satisfaction,
    season,
    whatCouldImproveItems,
    whatWentWellItems,
  ]);

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const satisfactionLevels = [
    { level: 1, emoji: '😫', label: t('quest.review.satisfaction_1') },
    { level: 2, emoji: '😐', label: t('quest.review.satisfaction_2') },
    { level: 3, emoji: '😊', label: t('quest.review.satisfaction_3') },
    { level: 4, emoji: '😄', label: t('quest.review.satisfaction_4') },
    { level: 5, emoji: '🤩', label: t('quest.review.satisfaction_5') },
  ];

  if (!season) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={phase === 'analyzing' ? () => { } : handleClose}
      title={t('season.review.modal_title')}
      subtitle={phase === 'analyzing' ? t('review.subtitle_waiting') : phase === 'result' ? undefined : t('season.review.modal_subtitle')}
      size="sm"
    >
      {phase === 'analyzing' && (
        <AnalyzingContainer>
          <AnalyzingIcon>📜</AnalyzingIcon>
          <AnalyzingText>{currentStep?.text || t('chapter.review.analyzing_step_1')}</AnalyzingText>
          <ProgressBar>
            <ProgressFill $progress={currentStep?.progress || 0} />
          </ProgressBar>
        </AnalyzingContainer>
      )}

      {phase === 'result' && analysisResult && (
        <ResultContainer>
          <SeasonInfo>
            <SeasonTitle>✅ {season.name}</SeasonTitle>
            <SeasonMeta>
              <MetaItem>{t('chapter.review.meta_duration', { duration: seasonStats.duration })}</MetaItem>
              <MetaItem>{t('season.review.meta_completed', { completed: seasonStats.completed, total: seasonStats.total })}</MetaItem>
            </SeasonMeta>
          </SeasonInfo>

          <AffirmationBox>{analysisResult.affirmation}</AffirmationBox>

          {analysisResult.attributeGains.length > 0 && (
            <ResultSection>
              <ResultTitle>{t('review.attribute_gains')}</ResultTitle>
              <ResultList>
                {analysisResult.attributeGains.map((g, i) => (
                  <li key={i}><strong>{g.attribute}</strong>: {g.reason}</li>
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

          <ResultSection>
            <ResultTitle>{t('review.result_summary')}</ResultTitle>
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
              <ResultTitle>{t('review.result_growth_suggestions')}</ResultTitle>
              <ResultList>
                {analysisResult.growthSuggestions.map((suggestion, i) => (
                  <li key={i}>{suggestion}</li>
                ))}
              </ResultList>
            </ResultSection>
          )}

          <ButtonRow>
            <Button onClick={handleClose}>{t('quest.review.done')}</Button>
          </ButtonRow>
        </ResultContainer>
      )}

      {phase === 'review' && (
        <ReviewContainer>
          <SeasonInfo>
            <SeasonTitle>📜 {season.name}</SeasonTitle>
            <SeasonMeta>
              <MetaItem>{t('chapter.review.meta_duration', { duration: seasonStats.duration })}</MetaItem>
              <MetaItem>{t('season.review.meta_completed', { completed: seasonStats.completed, total: seasonStats.total })}</MetaItem>
            </SeasonMeta>
          </SeasonInfo>

          <div>
            <MetricLabel>{t('quest.review.overall_satisfaction')}</MetricLabel>
            <SatisfactionButtons>
              {satisfactionLevels.map((level) => (
                <SatisfactionButton
                  key={level.level}
                  type="button"
                  $selected={satisfaction === level.level}
                  onClick={() => setSatisfaction(level.level)}
                >
                  <span>{level.emoji}</span>
                  <span>{level.label}</span>
                </SatisfactionButton>
              ))}
            </SatisfactionButtons>
          </div>

          <div>
            <MetricLabel>{t('review.completed_challenges_label')}</MetricLabel>
            <ListInput
              values={completedChallenges}
              onChange={setCompletedChallenges}
              placeholder={t('review.completed_challenges_placeholder')}
              addLabel={t('review.add_more')}
            />
          </div>

          <div>
            <MetricLabel>{t('review.went_well_label')}</MetricLabel>
            <ListInput
              values={whatWentWellItems}
              onChange={setWhatWentWellItems}
              placeholder={t('review.went_well_placeholder')}
              addLabel={t('review.add_more')}
            />
          </div>

          <div>
            <MetricLabel>{t('review.could_improve_label')}</MetricLabel>
            <ListInput
              values={whatCouldImproveItems}
              onChange={setWhatCouldImproveItems}
              placeholder={t('review.could_improve_placeholder')}
              addLabel={t('review.add_more')}
            />
          </div>

          <div>
            <MetricLabel htmlFor="season-adjustment">{t('review.adjustment_plan_label')}</MetricLabel>
            <Textarea
              id="season-adjustment"
              value={adjustmentPlan}
              onChange={(e) => setAdjustmentPlan(e.target.value)}
              placeholder={t('review.adjustment_plan_placeholder')}
              rows={3}
            />
          </div>

          <div>
            <MetricLabel htmlFor="season-review-note">{t('review.comment_label')}</MetricLabel>
            <Textarea
              id="season-review-note"
              value={review}
              onChange={(e) => setReview(e.target.value)}
              placeholder={t('review.comment_placeholder')}
              rows={3}
            />
          </div>

          <ButtonRow>
            <Button variant="secondary" onClick={handleClose}>
              {t('quest.review.skip')}
            </Button>
            <Button onClick={handleSubmit}>{t('quest.review.submit')}</Button>
          </ButtonRow>
        </ReviewContainer>
      )}
    </Modal>
  );
}

export default SeasonReviewModal;
