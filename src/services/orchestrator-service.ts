import type { MonitorObservation, MonitorRecommendation, MonitorRecommendationStatus } from '../types/planner';

const AUTO_OPEN_COOLDOWN_MS = 12 * 60 * 60 * 1000;
const RESURFACE_AFTER_MS = 24 * 60 * 60 * 1000;

function getSeverityWeight(severity: MonitorObservation['severity']) {
  switch (severity) {
    case 'critical': return 120;
    case 'high': return 90;
    case 'medium': return 60;
    default: return 30;
  }
}

function computeAttentionScore(params: {
  observation: MonitorObservation;
  status: MonitorRecommendationStatus;
  createdAt: string;
  lastActivatedAt: string;
  resurfacedCount: number;
  lastPromptedAt?: string;
  now: string;
}) {
  if (params.status !== 'active') return 0;
  const nowMs = new Date(params.now).getTime();
  const activatedMs = new Date(params.lastActivatedAt).getTime();
  const ageHours = Math.max(0, (nowMs - activatedMs) / (60 * 60 * 1000));
  const promptedPenalty = params.lastPromptedAt
    ? Math.max(0, 24 - (nowMs - new Date(params.lastPromptedAt).getTime()) / (60 * 60 * 1000))
    : 0;
  return Math.round(
    getSeverityWeight(params.observation.severity)
    + Math.min(40, ageHours * 2)
    + params.resurfacedCount * 12
    - promptedPenalty
  );
}

function shouldAutoOpen(params: {
  observation: MonitorObservation;
  status: MonitorRecommendationStatus;
  sourceChanged: boolean;
  resurfaced: boolean;
  attentionScore: number;
  lastPromptedAt?: string;
  now: string;
}) {
  if (params.status !== 'active') return false;
  if (params.observation.severity !== 'critical' && params.observation.severity !== 'high') return false;
  const cooldownExpired = !params.lastPromptedAt
    || new Date(params.now).getTime() - new Date(params.lastPromptedAt).getTime() >= AUTO_OPEN_COOLDOWN_MS;
  if (!cooldownExpired) return false;
  return params.sourceChanged || params.resurfaced || params.attentionScore >= 120;
}

function buildRecommendationFromObservation(
  observation: MonitorObservation,
  previous: MonitorRecommendation | undefined,
  now: string,
): MonitorRecommendation {
  const sourceChanged = !previous || previous.sourceUpdatedAt !== observation.updatedAt;
  const snoozeStillActive = previous?.status === 'snoozed'
    && !!previous.snoozedUntil
    && new Date(previous.snoozedUntil).getTime() > new Date(now).getTime()
    && !sourceChanged;

  let status: MonitorRecommendationStatus = 'active';
  let resurfaced = false;
  if (snoozeStillActive) {
    status = 'snoozed';
  } else if ((previous?.status === 'resolved' || previous?.status === 'dismissed') && !sourceChanged) {
    status = previous.status;
  } else if (previous?.status === 'snoozed' && !snoozeStillActive) {
    resurfaced = true;
  }

  const firstActivatedAt = previous?.firstActivatedAt || now;
  const lastActivatedAt = status === 'active'
    ? (previous?.status !== 'active' || sourceChanged ? now : (previous?.lastActivatedAt || now))
    : (previous?.lastActivatedAt || firstActivatedAt);
  const resurfacedCount = previous
    ? (resurfaced ? previous.resurfacedCount + 1 : previous.resurfacedCount)
    : 0;
  const attentionScore = computeAttentionScore({
    observation,
    status,
    createdAt: previous?.createdAt || observation.createdAt || now,
    lastActivatedAt,
    resurfacedCount,
    lastPromptedAt: previous?.lastPromptedAt,
    now,
  });
  const autoOpenEligible = shouldAutoOpen({
    observation,
    status,
    sourceChanged,
    resurfaced,
    attentionScore,
    lastPromptedAt: previous?.lastPromptedAt,
    now,
  });

  return {
    id: `rec_${observation.id}`,
    insightId: observation.id,
    category: observation.category,
    severity: observation.severity,
    scope: observation.scope,
    entityId: observation.entityId,
    seasonId: observation.seasonId,
    chapterId: observation.chapterId,
    questId: observation.questId,
    title: observation.title,
    summary: observation.message,
    rationale: observation.reasonCode,
    recommendedAction: observation.recommendedAction,
    reasonCode: observation.reasonCode,
    status,
    attentionScore,
    resurfacedCount,
    createdAt: previous?.createdAt || observation.createdAt || now,
    updatedAt: now,
    sourceUpdatedAt: observation.updatedAt,
    firstActivatedAt,
    lastActivatedAt,
    ...(previous?.lastPromptedAt ? { lastPromptedAt: previous.lastPromptedAt } : {}),
    ...(autoOpenEligible ? { autoOpenEligible } : { autoOpenEligible: false }),
    ...(status === 'snoozed' && previous?.snoozedUntil ? { snoozedUntil: previous.snoozedUntil } : {}),
    ...(status === 'resolved' && previous?.resolvedAt ? { resolvedAt: previous.resolvedAt } : {}),
    ...(status === 'dismissed' && previous?.dismissedAt ? { dismissedAt: previous.dismissedAt } : {}),
  };
}

interface BuildRecommendationParams {
  observations: MonitorObservation[];
  previousRecommendations?: MonitorRecommendation[];
  now?: string;
}

export function buildRecommendations(params: BuildRecommendationParams): MonitorRecommendation[] {
  const now = params.now || new Date().toISOString();
  const previousRecommendationMap = new Map((params.previousRecommendations || []).map((item) => [item.id, item]));
  const nextRecommendationIds = new Set(params.observations.map((observation) => `rec_${observation.id}`));

  const nextRecommendations = params.observations.map((observation) => {
    const previous = previousRecommendationMap.get(`rec_${observation.id}`);
    const next = buildRecommendationFromObservation(observation, previous, now);
    if (
      next.status === 'active' &&
      !next.autoOpenEligible &&
      new Date(now).getTime() - new Date(next.lastActivatedAt).getTime() >= RESURFACE_AFTER_MS &&
      (!next.lastPromptedAt || new Date(now).getTime() - new Date(next.lastPromptedAt).getTime() >= RESURFACE_AFTER_MS)
    ) {
      return {
        ...next,
        attentionScore: next.attentionScore + 18,
        autoOpenEligible: next.severity === 'critical',
      };
    }
    return next;
  });

  const archivedRecommendations = (params.previousRecommendations || []).filter((item) => {
    if (nextRecommendationIds.has(item.id)) return false;
    return item.status === 'resolved' || item.status === 'dismissed';
  });

  return [...nextRecommendations, ...archivedRecommendations]
    .sort((a, b) => {
      if (a.status === 'active' && b.status === 'active') return b.attentionScore - a.attentionScore;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    })
    .slice(0, 200);
}
