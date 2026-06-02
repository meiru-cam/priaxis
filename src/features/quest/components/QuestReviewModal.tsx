/**
 * QuestReviewModal Component
 * Modal for reviewing quest (副本) completion
 */

import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import styled from 'styled-components';
import { Modal, Button, Textarea, Input } from '../../../components/ui';
import {
    ReviewContainer,
    ReviewInfoCard as QuestInfo,
    ReviewInfoTitle as QuestTitle,
    ReviewInfoMeta as QuestMeta,
    ReviewMetaItem as MetaItem,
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
import { analyzeCompletion } from '../../../services/ai-analysis';
import type { CompletionReviewOutput } from '../../../services/ai-analysis';
import type { MainQuest, CustomTask, ReviewDetails } from '../../../types/task';
import { useTranslation } from '../../../lib/i18n/useTranslation';

interface QuestReviewModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (review: QuestReviewData) => void;
    quest: MainQuest | null;
    linkedTasks?: CustomTask[];
}

export interface QuestReviewData {
    questId: string;
    review: string;
    satisfaction: number;
    reviewDetails?: ReviewDetails;
}

type ModalPhase = 'review' | 'analyzing' | 'result';

const ListInput = styled.div`
    display: flex;
    flex-direction: column;
    gap: 8px;
`;

const ListItem = styled.div`
    display: flex;
    gap: 8px;
    align-items: center;
`;

const RemoveButton = styled.button`
    border: 1px solid ${({ theme }) => theme.colors.border.secondary};
    background: ${({ theme }) => theme.colors.bg.tertiary};
    color: ${({ theme }) => theme.colors.text.secondary};
    border-radius: 8px;
    padding: 8px 10px;
    cursor: pointer;
`;


export function QuestReviewModal({
    isOpen,
    onClose,
    onSubmit,
    quest,
    linkedTasks = [],
}: QuestReviewModalProps) {
    const { t } = useTranslation();
    const [review, setReview] = useState('');
    const [completedChallenges, setCompletedChallenges] = useState<string[]>(['']);
    const [whatWentWellItems, setWhatWentWellItems] = useState<string[]>(['']);
    const [whatCouldImproveItems, setWhatCouldImproveItems] = useState<string[]>(['']);
    const [adjustmentPlan, setAdjustmentPlan] = useState('');
    const [satisfaction, setSatisfaction] = useState<number>(5);

    // AI Analysis state
    const [phase, setPhase] = useState<ModalPhase>('review');
    const [analyzingStep, setAnalyzingStep] = useState(0);
    const [analysisResult, setAnalysisResult] = useState<CompletionReviewOutput | null>(null);
    const activeRequestRef = useRef(0);

    const [quoteIndex, setQuoteIndex] = useState(0);

    const analyzingSteps = [
        { text: t('quest.review.analyzing_step_1'), progress: 25 },
        { text: t('quest.review.analyzing_step_2'), progress: 50 },
        { text: t('quest.review.analyzing_step_3'), progress: 75 },
        { text: t('quest.review.analyzing_step_4'), progress: 100 },
    ];

    const quoteKeys = [
        'quest.review.quote_1',
        'quest.review.quote_2',
        'quest.review.quote_3',
        'quest.review.quote_4',
        'quest.review.quote_5',
    ] as const;
    const quote = t(quoteKeys[quoteIndex] ?? quoteKeys[0]);

    useEffect(() => {
        if (!isOpen || !quest?.id) return;
        setQuoteIndex(Math.floor(Math.random() * 5));
    }, [isOpen, quest?.id]);

    const satisfactionLevels = [
        { level: 1, emoji: '😫', label: t('quest.review.satisfaction_1') },
        { level: 2, emoji: '😐', label: t('quest.review.satisfaction_2') },
        { level: 3, emoji: '😊', label: t('quest.review.satisfaction_3') },
        { level: 4, emoji: '😄', label: t('quest.review.satisfaction_4') },
        { level: 5, emoji: '🤩', label: t('quest.review.satisfaction_5') },
    ];

    // Calculate quest stats
    const questStats = useMemo(() => {
        if (!quest) return { duration: 0, taskCount: 0, completedCount: 0 };

        const startDate = quest.startDate ? new Date(quest.startDate) : new Date(quest.createdAt);
        const endDate = new Date();
        const durationDays = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));

        const completedCount = linkedTasks.filter(t => t.completed).length;

        return {
            duration: durationDays,
            taskCount: linkedTasks.length,
            completedCount,
        };
    }, [quest, linkedTasks]);

    const resetForm = useCallback(() => {
        setReview('');
        setCompletedChallenges(['']);
        setWhatWentWellItems(['']);
        setWhatCouldImproveItems(['']);
        setAdjustmentPlan('');
        setSatisfaction(5);
        setPhase('review');
        setAnalyzingStep(0);
        setAnalysisResult(null);
        activeRequestRef.current += 1;
    }, []);

    useEffect(() => {
        if (!isOpen) {
            resetForm();
        }
    }, [isOpen, resetForm]);

    const handleSubmit = async () => {
        if (!quest || phase === 'analyzing') return;
        activeRequestRef.current += 1;
        const requestId = activeRequestRef.current;
        const currentQuestId = quest.id;
        const normalizedReview = review.trim();
        const normalizedChallenges = completedChallenges.map((item) => item.trim()).filter(Boolean);
        const normalizedWentWell = whatWentWellItems.map((item) => item.trim()).filter(Boolean);
        const normalizedCouldImprove = whatCouldImproveItems.map((item) => item.trim()).filter(Boolean);
        const normalizedAdjustmentPlan = adjustmentPlan.trim();

        // Submit the review data first
        onSubmit({
            questId: quest.id,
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

        // Start analyzing phase
        setPhase('analyzing');

        // Animate through steps
        for (let i = 0; i < analyzingSteps.length; i++) {
            if (!isOpen || activeRequestRef.current !== requestId || quest?.id !== currentQuestId) {
                return;
            }
            setAnalyzingStep(i);
            await new Promise((resolve) => setTimeout(resolve, 400));
        }

        // Generate summary
        try {
            const result = await analyzeCompletion({
                level: 'quest',
                entityName: quest.title,
                entityDescription: quest.description,
                userReview: normalizedReview,
                satisfaction,
                language: 'en',
                childSummary: linkedTasks.filter(t => t.completed).map(t => t.name).join(', '),
            });
            if (!isOpen || quest?.id !== currentQuestId || activeRequestRef.current !== requestId) {
                return;
            }
            if (result.success && result.analysis) {
                setAnalysisResult(result.analysis);
            } else {
                setAnalysisResult(null);
            }
        } catch {
            if (!isOpen || quest?.id !== currentQuestId || activeRequestRef.current !== requestId) {
                return;
            }
            setAnalysisResult(null);
        }

        if (!isOpen || quest?.id !== currentQuestId || activeRequestRef.current !== requestId) {
            return;
        }
        setPhase('result');
    };

    const handleSkip = () => {
        if (!quest) return;

        onSubmit({
            questId: quest.id,
            review: '',
            satisfaction: 5,
        });

        resetForm();
        onClose();
    };

    const handleClose = useCallback(() => {
        resetForm();
        onClose();
    }, [resetForm, onClose]);

    if (!quest) return null;

    const addListItem = (setter: (next: string[]) => void, source: string[]) => {
        setter([...source, '']);
    };

    const updateListItem = (
        setter: (next: string[]) => void,
        source: string[],
        index: number,
        value: string
    ) => {
        const next = [...source];
        next[index] = value;
        setter(next);
    };

    const removeListItem = (setter: (next: string[]) => void, source: string[], index: number) => {
        if (source.length === 1) {
            setter(['']);
            return;
        }
        setter(source.filter((_, idx) => idx !== index));
    };

    // Render based on phase
    const renderContent = () => {
        switch (phase) {
            case 'analyzing':
                return (
                    <AnalyzingContainer>
                        <AnalyzingIcon>🎯</AnalyzingIcon>
                        <AnalyzingText>{analyzingSteps[analyzingStep]?.text}</AnalyzingText>
                        <ProgressBar>
                            <ProgressFill $progress={analyzingSteps[analyzingStep]?.progress || 0} />
                        </ProgressBar>
                    </AnalyzingContainer>
                );

            case 'result':
                return (
                    <ResultContainer>
                        <QuestInfo>
                            <QuestTitle>✅ {quest.title}</QuestTitle>
                            <QuestMeta>
                                <MetaItem>{t('quest.review.meta_duration', { duration: questStats.duration })}</MetaItem>
                                <MetaItem>{t('quest.review.meta_completed', { completed: questStats.completedCount, total: questStats.taskCount })}</MetaItem>
                            </QuestMeta>
                        </QuestInfo>

                        {analysisResult && (
                            <>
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
                            </>
                        )}

                        <ButtonRow>
                            <Button onClick={handleClose}>{t('quest.review.done')}</Button>
                        </ButtonRow>
                    </ResultContainer>
                );

            default: // review phase
                return (
                    <ReviewContainer>
                        <QuestInfo>
                            <QuestTitle>🎯 {quest.title}</QuestTitle>
                            <QuestMeta>
                                <MetaItem>{t('quest.review.meta_duration', { duration: questStats.duration })}</MetaItem>
                                <MetaItem>{t('quest.review.meta_completed_short', { completed: questStats.completedCount, total: questStats.taskCount })}</MetaItem>
                            </QuestMeta>
                        </QuestInfo>

                        <div style={{
                            background: 'linear-gradient(135deg, rgba(168, 85, 247, 0.1), rgba(59, 130, 246, 0.1))',
                            borderLeft: '4px solid #8b5cf6',
                            borderRadius: '0 10px 10px 0',
                            padding: '16px',
                            fontStyle: 'italic',
                            color: '#6b7280'
                        }}>
                            💫 {quote}
                        </div>

                        <SatisfactionGroup>
                            <MetricLabel>{t('quest.review.overall_satisfaction')}</MetricLabel>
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
                            <MetricLabel>{t('review.completed_challenges_label')}</MetricLabel>
                            <ListInput>
                                {completedChallenges.map((item, index) => (
                                    <ListItem key={`quest-challenge-${index}`}>
                                        <Input
                                            value={item}
                                            onChange={(e) => updateListItem(setCompletedChallenges, completedChallenges, index, e.target.value)}
                                            placeholder={t('review.completed_challenges_placeholder')}
                                        />
                                        <RemoveButton type="button" onClick={() => removeListItem(setCompletedChallenges, completedChallenges, index)}>
                                            ✕
                                        </RemoveButton>
                                    </ListItem>
                                ))}
                                <Button type="button" variant="ghost" size="sm" onClick={() => addListItem(setCompletedChallenges, completedChallenges)}>
                                    {t('review.add_more')}
                                </Button>
                            </ListInput>
                        </MetricGroup>

                        <MetricGroup>
                            <MetricLabel>{t('review.went_well_label')}</MetricLabel>
                            <ListInput>
                                {whatWentWellItems.map((item, index) => (
                                    <ListItem key={`quest-good-${index}`}>
                                        <Input
                                            value={item}
                                            onChange={(e) => updateListItem(setWhatWentWellItems, whatWentWellItems, index, e.target.value)}
                                            placeholder={t('review.went_well_placeholder')}
                                        />
                                        <RemoveButton type="button" onClick={() => removeListItem(setWhatWentWellItems, whatWentWellItems, index)}>
                                            ✕
                                        </RemoveButton>
                                    </ListItem>
                                ))}
                                <Button type="button" variant="ghost" size="sm" onClick={() => addListItem(setWhatWentWellItems, whatWentWellItems)}>
                                    {t('review.add_more')}
                                </Button>
                            </ListInput>
                        </MetricGroup>

                        <MetricGroup>
                            <MetricLabel>{t('review.could_improve_label')}</MetricLabel>
                            <ListInput>
                                {whatCouldImproveItems.map((item, index) => (
                                    <ListItem key={`quest-improve-${index}`}>
                                        <Input
                                            value={item}
                                            onChange={(e) => updateListItem(setWhatCouldImproveItems, whatCouldImproveItems, index, e.target.value)}
                                            placeholder={t('review.could_improve_placeholder')}
                                        />
                                        <RemoveButton type="button" onClick={() => removeListItem(setWhatCouldImproveItems, whatCouldImproveItems, index)}>
                                            ✕
                                        </RemoveButton>
                                    </ListItem>
                                ))}
                                <Button type="button" variant="ghost" size="sm" onClick={() => addListItem(setWhatCouldImproveItems, whatCouldImproveItems)}>
                                    {t('review.add_more')}
                                </Button>
                            </ListInput>
                        </MetricGroup>

                        <MetricGroup>
                            <MetricLabel htmlFor="quest-adjustment">{t('review.adjustment_plan_label')}</MetricLabel>
                            <Textarea
                                id="quest-adjustment"
                                value={adjustmentPlan}
                                onChange={(e) => setAdjustmentPlan(e.target.value)}
                                placeholder={t('review.adjustment_plan_placeholder')}
                                minRows={2}
                            />
                        </MetricGroup>

                        <MetricGroup>
                            <MetricLabel htmlFor="quest-review">{t('quest.review.extra_label')}</MetricLabel>
                            <Textarea
                                id="quest-review"
                                name="review"
                                value={review}
                                onChange={(e) => setReview(e.target.value)}
                                placeholder={t('quest.review.extra_placeholder')}
                                minRows={2}
                            />
                        </MetricGroup>

                        <ButtonRow>
                            <Button type="button" variant="secondary" onClick={handleSkip}>
                                {t('quest.review.skip')}
                            </Button>
                            <Button onClick={handleSubmit}>
                                {t('quest.review.submit')}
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
                    ? t('quest.review.modal_title_analyzing')
                    : phase === 'result'
                        ? t('quest.review.modal_title_complete')
                        : t('quest.review.modal_title_complete')
            }
            subtitle={
                phase === 'analyzing'
                    ? t('quest.review.modal_subtitle_wait')
                    : phase === 'result'
                        ? undefined
                        : t('quest.review.modal_subtitle_record')
            }
            size="md"
        >
            {renderContent()}
        </Modal>
    );
}

export default QuestReviewModal;
