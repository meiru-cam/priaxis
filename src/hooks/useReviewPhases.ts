/**
 * useReviewPhases — three-phase state machine for review/reflection modals.
 *
 * Shared by TaskReviewModal and SeasonReviewModal. Each modal has the same
 * shape: form input → animated analyzing → AI result. This hook
 * owns the phase state, optional step animation, and the result store, so
 * each modal only writes its own form fields and the analyze callback.
 */

import { useCallback, useState } from 'react';

export type ReviewPhase = 'review' | 'analyzing' | 'result';

export interface ReviewStep {
  text: string;
  progress: number;
}

export interface UseReviewPhasesOptions {
  steps?: ReadonlyArray<ReviewStep>;
  stepDelayMs?: number;
}

export interface UseReviewPhasesReturn<TResult> {
  phase: ReviewPhase;
  analyzingStep: number;
  currentStep: ReviewStep | undefined;
  analysisResult: TResult | null;
  setAnalysisResult: (result: TResult | null) => void;
  runAnalysis: (analyze: () => Promise<TResult | null>) => Promise<void>;
  reset: () => void;
}

const DEFAULT_STEP_DELAY_MS = 500;

export function useReviewPhases<TResult>(
  options: UseReviewPhasesOptions = {}
): UseReviewPhasesReturn<TResult> {
  const { steps, stepDelayMs = DEFAULT_STEP_DELAY_MS } = options;

  const [phase, setPhase] = useState<ReviewPhase>('review');
  const [analyzingStep, setAnalyzingStep] = useState(0);
  const [analysisResult, setAnalysisResult] = useState<TResult | null>(null);

  const reset = useCallback(() => {
    setPhase('review');
    setAnalyzingStep(0);
    setAnalysisResult(null);
  }, []);

  const runAnalysis = useCallback(
    async (analyze: () => Promise<TResult | null>) => {
      setPhase('analyzing');
      setAnalyzingStep(0);

      if (steps && steps.length > 0) {
        for (let i = 0; i < steps.length; i++) {
          setAnalyzingStep(i);
          await new Promise((resolve) => setTimeout(resolve, stepDelayMs));
        }
      }

      try {
        const result = await analyze();
        setAnalysisResult(result);
      } catch {
        setAnalysisResult(null);
      }

      setPhase('result');
    },
    [steps, stepDelayMs]
  );

  return {
    phase,
    analyzingStep,
    currentStep: steps?.[analyzingStep],
    analysisResult,
    setAnalysisResult,
    runAnalysis,
    reset,
  };
}
