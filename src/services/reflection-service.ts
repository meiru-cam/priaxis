/**
 * Reflection Service
 * 复盘系统服务 - 任务复盘、副本总结、周期回顾
 */

import type { TaskReflection } from '../types/planner';
import type { CustomTask, MainQuest, Season } from '../types/task';
import type {
    ReflectionPeriod,
    PeriodReport,
    DayReport,
    WeekReport,
    MonthReport,
    QuarterReport,
    YearReport,
    QuestDelta,
    QuestRef,
    SeasonRef,
    SeasonProgressSnapshot,
    ValueAlignmentBreakdown,
    ValueArcData,
    ValueArcRow,
    ValueTag,
} from '../types/reflection';
import { VALUE_TAGS } from '../types/reflection';
import { MOOD_RANK } from '../types/mood';
import type { GameEvent } from '../types/event';
import type { DateRange } from '../lib/reflection-period';
import { parseDateKey, dateKeyFor } from '../lib/reflection-period';
import { sumTaskFocusMinutes } from '../lib/focus-time';
import { getSeasonRange } from '../lib/season-range';
import { callLLM } from './llm-client';
import { useGameStore } from '../stores/game-store';
import { selectTasks, selectArchivedTasks, selectQuests, selectActiveSeasons, selectSeasonHistory, selectAllSeasons, selectEvents, selectHabits } from '../stores/selectors';
import { useJournalStore } from '../stores/journal-store';
import { toDateKey } from '../stores/helpers/date-utils';

// ==================== Types ====================

export interface QuestSummary {
  questId: string;
  questTitle: string;
  completedAt: string;

  stats: {
    totalTasks: number;
    completedTasks: number;
    duration: number; // days
    avgSatisfaction: number;
    totalFocusTime: number;
  };

  highlights: string[];
  challenges: string[];
  learnings: string[];

  // AI 生成
  aiSummary?: string;
}

// ==================== Task Reflection ====================

/**
 * 创建任务复盘记录
 */
export function createTaskReflection(
  task: CustomTask,
  reviewData: {
    satisfactionScore: 1 | 2 | 3 | 4 | 5;
    goodPoints: string;
    improvements: string;
    delayReason?: string;
    energyState: 'high' | 'medium' | 'low';
    blockerAction?: string;
  },
  aiAnalysis?: TaskReflection['aiAnalysis']
): TaskReflection {
  return {
    taskId: task.id,
    taskName: task.name,
    completedAt: task.completedAt || new Date().toISOString(),
    satisfactionScore: reviewData.satisfactionScore,
    goodPoints: reviewData.goodPoints,
    improvements: reviewData.improvements,
    delayReason: reviewData.delayReason,
    energyState: reviewData.energyState,
    blockerAction: reviewData.blockerAction,
    aiAnalysis,
  };
}

// ==================== Quest Summary ====================

/**
 * 生成副本完成总结
 */
export async function generateQuestSummary(
  quest: MainQuest,
  completedTasks: CustomTask[],
  reflections: TaskReflection[]
): Promise<QuestSummary> {
  // 计算基础统计
  const questReflections = reflections.filter(r =>
    completedTasks.some(t => t.id === r.taskId)
  );

  const avgSatisfaction = questReflections.length > 0
    ? questReflections.reduce((sum, r) => sum + r.satisfactionScore, 0) / questReflections.length
    : 0;

  const totalFocusTime = sumTaskFocusMinutes(completedTasks);

  const startDate = quest.createdAt ? new Date(quest.createdAt) : new Date();
  const endDate = quest.completedAt ? new Date(quest.completedAt) : new Date();
  const duration = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));

  // 提取亮点和挑战
  const highlights = questReflections
    .filter(r => r.satisfactionScore >= 4)
    .map(r => r.goodPoints)
    .filter(Boolean)
    .slice(0, 3);

  const challenges = questReflections
    .filter(r => r.delayReason)
    .map(r => r.delayReason!)
    .filter(Boolean)
    .slice(0, 3);

  const learnings = questReflections
    .map(r => r.improvements)
    .filter(Boolean)
    .slice(0, 3);

  const summary: QuestSummary = {
    questId: quest.id,
    questTitle: quest.title,
    completedAt: quest.completedAt || new Date().toISOString(),
    stats: {
      totalTasks: completedTasks.length,
      completedTasks: completedTasks.filter(t => t.completed).length,
      duration,
      avgSatisfaction,
      totalFocusTime,
    },
    highlights,
    challenges,
    learnings,
  };

  return summary;
}

// ==================== Period Report ====================
//
// `generateReport(period, dateKey)` is the entry point for the merged
// Reflection feature. It returns a strongly-typed discriminated PeriodReport,
// and routes to one of 5 focused dispatchers below.
//
// The LLM narrative call is factored out into `./llm-client` so report
// generation can be unit-tested with vi.mock(...). The legacy
// `generatePeriodSummary` / `generateDailySummary` / `exportRLTrainingData`
// helpers were removed in T17 alongside the SummaryDashboard call site.

/**
 * Generate a structured `PeriodReport` for the given period + dateKey.
 *
 * Pulls live state from `useGameStore` / `useJournalStore` at call time, so
 * callers don't have to thread tasks/quests/seasons through props.
 *
 * Each call returns a fresh PeriodReport with deterministic
 * `id = "rep-{period}-{dateKey}"`. Callers that persist reports
 * should treat the id as a unique key: regenerating REPLACES the
 * previously stored report for that (period, dateKey), it does
 * NOT append. See journal-store.reports[period] write logic.
 */
export async function generateReport(
    period: ReflectionPeriod,
    dateKey: string,
): Promise<PeriodReport> {
    const { range } = parseDateKey(dateKey);
    switch (period) {
        case 'day': return generateDayReport(dateKey, range);
        case 'week': return generateWeekReport(dateKey, range);
        case 'month': return generateMonthReport(dateKey, range);
        case 'quarter': return generateQuarterReport(dateKey, range);
        case 'year': return generateYearReport(dateKey, range);
    }
}

// ─── Dispatchers ─────────────────────────────────────────────────────────────

async function generateDayReport(dateKey: string, _range: DateRange): Promise<DayReport> {
    const journal = useJournalStore.getState();
    const game = useGameStore.getState();
    const dayEntry = journal.reviews.day.find((r) => r.dateKey === dateKey);

    const tasksDone = selectTasks(game).filter(
        (t) => !!t.completedAt && t.completedAt.slice(0, 10) === dateKey,
    ).length;

    // Habits checked: count habits that have any completion on this date.
    const habitsChecked = (selectHabits(game) ?? []).reduce((sum, h) => {
        const count = h.completionHistory?.[dateKey]?.count ?? 0;
        return sum + (count > 0 ? 1 : 0);
    }, 0);

    const averageMood = dayEntry?.mood ? MOOD_RANK[dayEntry.mood] : null;

    const prompt = buildPromptDay(dateKey, tasksDone, habitsChecked, averageMood);
    const { narrative } = await callLLM({ prompt, period: 'day' });

    return {
        id: `rep-day-${dateKey}`,
        period: 'day',
        dateKey,
        generatedAt: new Date().toISOString(),
        narrative,
        tasksDone,
        habitsChecked,
        averageMood,
    };
}

// Quest deltas use a task-completion-based heuristic since MainQuest has no
// progressHistory: delta ≈ (tasks completed this period / total quest tasks).
// Quests with 0 completions in the range are excluded.
async function generateWeekReport(dateKey: string, range: DateRange): Promise<WeekReport> {
    const game = useGameStore.getState();
    const journal = useJournalStore.getState();

    const startMs = range.start.getTime();
    const endMs = range.end.getTime() + 86_400_000 - 1;

    const allTasks: CustomTask[] = [
        ...(selectTasks(game) ?? []),
        ...(selectArchivedTasks(game) ?? []),
    ];

    const taskLinksToQuest = (t: CustomTask, questId: string): boolean =>
        t.linkedMainQuestId === questId || t.linkedQuestId === questId;

    const questDeltas: QuestDelta[] = [];
    for (const q of selectQuests(game)) {
        // Tasks linked to this quest that completed during the range
        const tasksDoneThisPeriod = allTasks.filter((t) => {
            if (!taskLinksToQuest(t, q.id)) return false;
            if (!t.completedAt) return false;
            const ms = new Date(t.completedAt).getTime();
            return ms >= startMs && ms <= endMs;
        }).length;

        if (tasksDoneThisPeriod === 0) continue; // quest not touched this period

        // Total tasks linked to this quest (active + archived)
        const totalTasks = allTasks.filter((t) => taskLinksToQuest(t, q.id)).length;

        // Heuristic: assume each completed task advanced the quest by 1/totalTasks
        const deltaFraction = totalTasks > 0 ? tasksDoneThisPeriod / totalTasks : 0;
        const endProgress = (q.progress ?? 0) / 100; // normalise to 0–1
        const startProgress = Math.max(0, endProgress - deltaFraction);

        questDeltas.push({
            id: q.id,
            title: q.title,
            category: q.seasonId
                ? questCategoryFromSeason(q.seasonId, selectActiveSeasons(game), selectSeasonHistory(game))
                : undefined,
            startProgress,
            endProgress,
            delta: endProgress - startProgress,
        });
    }
    questDeltas.sort((a, b) => b.delta - a.delta);

    // Top wins from daily reviews inside the week.
    const startKey = dateKeyFromDate(range.start);
    const endKey = dateKeyFromDate(range.end);
    const dailyReviews = journal.reviews.day.filter(
        (r) => r.dateKey >= startKey && r.dateKey <= endKey,
    );
    const topWins = dailyReviews
        .flatMap((r) => r.successes.slice(0, 1).map((s) => s.content))
        .slice(0, 5);

    const prompt = buildPromptWeek(dateKey, questDeltas, topWins);
    const { narrative } = await callLLM({ prompt, period: 'week' });

    return {
        id: `rep-week-${dateKey}`,
        period: 'week',
        dateKey,
        generatedAt: new Date().toISOString(),
        narrative,
        questDeltas,
        topWins,
    };
}

async function generateMonthReport(dateKey: string, range: DateRange): Promise<MonthReport> {
    const game = useGameStore.getState();
    const startMs = range.start.getTime();
    const endMs = range.end.getTime() + 86_400_000 - 1;

    const questsCompleted: QuestRef[] = selectQuests(game)
        .filter((q) => {
            if (q.status !== 'completed' || !q.completedAt) return false;
            const ts = new Date(q.completedAt).getTime();
            return ts >= startMs && ts <= endMs;
        })
        .map((q) => ({
            id: q.id,
            title: q.title,
            category: q.seasonId
                ? questCategoryFromSeason(q.seasonId, selectActiveSeasons(game), selectSeasonHistory(game))
                : undefined,
        }));

    // Active season (if any) at this point in time.
    const activeSeason = selectActiveSeasons(game)[0];
    const seasonProgress = computeSeasonProgress(activeSeason, range.end);

    const prompt = buildPromptMonth(dateKey, questsCompleted, seasonProgress);
    const { narrative } = await callLLM({ prompt, period: 'month' });

    return {
        id: `rep-month-${dateKey}`,
        period: 'month',
        dateKey,
        generatedAt: new Date().toISOString(),
        narrative,
        questsCompleted,
        seasonProgress,
    };
}

async function generateQuarterReport(dateKey: string, range: DateRange): Promise<QuarterReport> {
    const game = useGameStore.getState();
    const startMs = range.start.getTime();
    const endMs = range.end.getTime() + 86_400_000 - 1;

    const allSeasons: Season[] = selectAllSeasons(game);

    const seasonsCompleted: SeasonRef[] = allSeasons
        .filter((s) => {
            const completionTs = s.completedAt
                ? new Date(s.completedAt).getTime()
                : s.endDate
                    ? new Date(s.endDate).getTime()
                    : null;
            if (completionTs == null) return false;
            return completionTs >= startMs && completionTs <= endMs;
        })
        .map((s) => ({
            id: s.id,
            name: s.name,
            // Season.values is string[] in storage; narrow to ValueTag at the boundary.
            // Legacy values that aren't ValueTags are dropped (acceptable per plan).
            values: (s.values ?? []).filter((v): v is ValueTag =>
                (VALUE_TAGS as readonly string[]).includes(v),
            ),
        }));

    const valueAlignment = computeValueAlignment(range, selectEvents(useGameStore.getState()));

    const prompt = buildPromptQuarter(dateKey, seasonsCompleted, valueAlignment);
    const { narrative } = await callLLM({ prompt, period: 'quarter' });

    return {
        id: `rep-quarter-${dateKey}`,
        period: 'quarter',
        dateKey,
        generatedAt: new Date().toISOString(),
        narrative,
        seasonsCompleted,
        valueAlignment,
    };
}

async function generateYearReport(dateKey: string, _range: DateRange): Promise<YearReport> {
    const year = Number(dateKey);
    const valueArc = computeValueArc(year, selectEvents(useGameStore.getState()));
    const throughLine = pickThroughLine(valueArc);

    const prompt = buildPromptYear(dateKey, valueArc, throughLine);
    const { narrative } = await callLLM({ prompt, period: 'year' });

    return {
        id: `rep-year-${dateKey}`,
        period: 'year',
        dateKey,
        generatedAt: new Date().toISOString(),
        narrative,
        valueArc,
        throughLine,
    };
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function dateKeyFromDate(d: Date): string {
    return dateKeyFor('day', d);
}

function questCategoryFromSeason(
    seasonId: string,
    activeSeasons: Season[] | undefined,
    seasonHistory: Season[] | undefined,
): ValueTag | 'craft' | undefined {
    const all = [...(activeSeasons ?? []), ...(seasonHistory ?? [])];
    const season = all.find((s) => s.id === seasonId);
    if (!season) return undefined;
    const first = (season.values ?? [])[0];
    if (first && (VALUE_TAGS as readonly string[]).includes(first)) return first as ValueTag;
    if (first === 'craft') return 'craft';
    return undefined;
}

function computeSeasonProgress(
    season: Season | undefined,
    _asOf: Date,
): SeasonProgressSnapshot | null {
    if (!season) return null;
    // Placeholder: daysElapsedPct/pace will be computed properly in T15 once
    // SeasonProgress UI lands. For T5 we only need the data shape to exist
    // so MonthReport callers can render without crashing.
    return {
        seasonId: season.id,
        questCompletionPct: 0,
        daysElapsedPct: 0,
        pace: 'on-pace',
    };
}

function emptyXpByValue(): Record<ValueTag, number> {
    const out = {} as Record<ValueTag, number>;
    for (const v of VALUE_TAGS) out[v] = 0;
    return out;
}

/**
 * Value-alignment breakdown over a date range. Events with a valid
 * `details.value` ValueTag flow into `xpByValue`; events missing or carrying
 * an invalid value tag accumulate into `unassignedXp` so the UI can prompt
 * the user to tag their skills instead of silently dropping the XP.
 *
 * Exported and pure-parameter so panes and tests can drive it with arbitrary
 * event slices. Internal callers pass `useGameStore.getState().events`.
 */
export function computeValueAlignment(
    range: DateRange,
    events: GameEvent[],
): ValueAlignmentBreakdown {
    const startMs = range.start.getTime();
    const endMs = range.end.getTime() + 86_400_000 - 1;
    const xpByValue = emptyXpByValue();
    let unassignedXp = 0;

    for (const e of events) {
        if (e.type !== 'skill.xp.v2') continue;
        const ts = new Date(e.timestamp).getTime();
        if (ts < startMs || ts > endMs) continue;
        const details = e.details as { value?: string; xp?: number } | undefined;
        const tag = details?.value;
        const xp = details?.xp ?? 0;
        if (tag && (VALUE_TAGS as readonly string[]).includes(tag)) {
            xpByValue[tag as ValueTag] += xp;
        } else {
            unassignedXp += xp;
        }
    }

    const total = Object.values(xpByValue).reduce((a, b) => a + b, 0) || 1;
    const shareByValue = {} as Record<ValueTag, number>;
    for (const v of VALUE_TAGS) shareByValue[v] = xpByValue[v] / total;

    // Pick dominant value; ties break by VALUE_TAGS order.
    let dominantValue: ValueTag = VALUE_TAGS[0];
    let bestShare = -Infinity;
    for (const v of VALUE_TAGS) {
        if (shareByValue[v] > bestShare) {
            bestShare = shareByValue[v];
            dominantValue = v;
        }
    }

    return {
        xpByValue,
        shareByValue,
        dominantValue,
        underTarget: [],
        overTarget: [],
        unassignedXp,
    };
}

/**
 * 12-month value arc for a year. Events with a valid `details.value`
 * ValueTag flow into the matching monthly bucket; untagged or invalid-tag
 * events accumulate into top-level `unassignedXp`. Pure-parameter (see
 * `computeValueAlignment` doc for rationale).
 */
export function computeValueArc(year: number, events: GameEvent[]): ValueArcData {
    const rows: ValueArcRow[] = VALUE_TAGS.map((value) => ({
        value,
        monthlyXp: new Array(12).fill(0),
    }));
    let unassignedXp = 0;

    for (const e of events) {
        if (e.type !== 'skill.xp.v2') continue;
        const ts = new Date(e.timestamp);
        if (ts.getUTCFullYear() !== year) continue;
        const details = e.details as { value?: string; xp?: number } | undefined;
        const tag = details?.value;
        const xp = details?.xp ?? 0;
        if (tag && (VALUE_TAGS as readonly string[]).includes(tag)) {
            const row = rows.find((r) => r.value === tag);
            if (row) row.monthlyXp[ts.getUTCMonth()] += xp;
        } else {
            unassignedXp += xp;
        }
    }

    return { rows, unassignedXp };
}

// ─── Per-period aggregator helpers ────────────────────────────────────────────
//
// Pure helpers consumed by MonthPane / QuarterPane / YearPane. Each takes
// already-fetched events/quests/seasons + a DateRange and returns a rolled-up
// stat. No store access — call sites pass `useGameStore.getState()` values in.

function isInRange(timestamp: string, range: DateRange): boolean {
    const ts = new Date(timestamp).getTime();
    const startMs = range.start.getTime();
    const endMs = range.end.getTime() + 86_400_000 - 1;
    return ts >= startMs && ts <= endMs;
}

/** Sum of XP from `skill.xp.v2` events whose timestamp falls inside `range`. */
export function computeXpInRange(events: GameEvent[], range: DateRange): number {
    let total = 0;
    for (const e of events) {
        if (e.type !== 'skill.xp.v2') continue;
        if (!isInRange(e.timestamp, range)) continue;
        const xp = (e.details as { xp?: number } | undefined)?.xp ?? 0;
        total += xp;
    }
    return total;
}

/**
 * Group XP by skill name across `skill.xp.v2` events in range. Returns
 * `[{ skill, xp }, ...]` sorted descending by XP. Used to populate the
 * QuarterPane "skill leader" card and any per-skill leaderboards.
 */
export function computeXpBySkillInRange(
    events: GameEvent[],
    range: DateRange,
): Array<{ skill: string; xp: number }> {
    const byName: Record<string, number> = {};
    for (const e of events) {
        if (e.type !== 'skill.xp.v2') continue;
        if (!isInRange(e.timestamp, range)) continue;
        const details = e.details as { skill?: string; xp?: number } | undefined;
        const skill = details?.skill;
        const xp = details?.xp ?? 0;
        if (!skill || skill.length === 0) continue;
        byName[skill] = (byName[skill] ?? 0) + xp;
    }
    return Object.entries(byName)
        .map(([skill, xp]) => ({ skill, xp }))
        .sort((a, b) => b.xp - a.xp);
}

/**
 * Partition quests into those completed within `range` vs everything else.
 * "Active" here is a residual bucket — it includes paused/dropped quests
 * and quests completed outside the window. Panes that need a stricter
 * "still running" view should filter further on `status`.
 */
export function computeQuestsInRange(
    quests: MainQuest[],
    range: DateRange,
): { completed: MainQuest[]; active: MainQuest[] } {
    const completed: MainQuest[] = [];
    const active: MainQuest[] = [];
    for (const q of quests) {
        if (q.status === 'completed' && q.completedAt && isInRange(q.completedAt, range)) {
            completed.push(q);
        } else {
            active.push(q);
        }
    }
    return { completed, active };
}

/**
 * Average per-quest progress *added during* `range`, expressed as 0..1.
 *
 * For each quest in `quests`:
 *   - skip if it was completed strictly before the month started,
 *   - skip if it has zero linked tasks,
 *   - otherwise delta = (tasks completed in range) / (total linked tasks).
 * Result is the arithmetic mean of non-skipped deltas, or 0 if none survive.
 *
 * `tasks` should be the concatenation of `customTasks + archivedTasks` so
 * archived tasks still count toward both the numerator and denominator —
 * matches the canonical derivation in progress-slice.recalculateQuestProgress.
 */
export function computeMonthQuestProgressDelta(
    quests: MainQuest[],
    tasks: CustomTask[],
    range: DateRange,
): number {
    const startKey = toDateKey(range.start);
    const endKey = toDateKey(range.end);
    const inRange = (iso?: string) => !!iso && iso.slice(0, 10) >= startKey && iso.slice(0, 10) <= endKey;
    const taskLinksToQuest = (t: CustomTask, questId: string): boolean =>
        t.linkedMainQuestId === questId || t.linkedQuestId === questId;

    const deltas: number[] = [];
    for (const q of quests) {
        if (q.completedAt && q.completedAt.slice(0, 10) < startKey) continue;
        const linked = tasks.filter((t) => taskLinksToQuest(t, q.id));
        if (linked.length === 0) continue;
        const doneInRange = linked.filter((t) => inRange(t.completedAt)).length;
        deltas.push(doneInRange / linked.length);
    }
    if (deltas.length === 0) return 0;
    return deltas.reduce((a, b) => a + b, 0) / deltas.length;
}

/**
 * Seasons whose lifecycle overlaps with `range`. Uses `getSeasonRange` to
 * read the canonical date fields, resolving the QuarterPane T15 TODO
 * around legacy field-name fallbacks. Open-ended seasons (no `endDate`,
 * no `completedAt`) are treated as "still running" — they overlap any
 * range that starts before they did.
 */
export function computeSeasonsTouchingRange(
    seasons: Season[],
    range: DateRange,
): Season[] {
    const rangeStartMs = range.start.getTime();
    const rangeEndMs = range.end.getTime() + 86_400_000 - 1;
    return seasons.filter((s) => {
        const sr = getSeasonRange(s);
        const startMs = sr.start.getTime();
        if (startMs > rangeEndMs) return false;
        if (sr.end === null) return true;
        return sr.end.getTime() >= rangeStartMs;
    });
}

function pickThroughLine(arc: ValueArcData): ValueTag {
    let best: ValueArcRow = arc.rows[0];
    let bestSum = -1;
    for (const r of arc.rows) {
        const sum = r.monthlyXp.reduce((a, b) => a + b, 0);
        if (sum > bestSum) {
            best = r;
            bestSum = sum;
        }
    }
    return best.value;
}

// TODO: prompt template — replace JSON placeholders with crafted prompts when
// prompt-engineering work lands. Structured-data extraction (above) is what
// matters for testability today.
function buildPromptDay(...args: unknown[]) { return JSON.stringify({ kind: 'day', args }); }
function buildPromptWeek(...args: unknown[]) { return JSON.stringify({ kind: 'week', args }); }
function buildPromptMonth(...args: unknown[]) { return JSON.stringify({ kind: 'month', args }); }
function buildPromptQuarter(...args: unknown[]) { return JSON.stringify({ kind: 'quarter', args }); }
function buildPromptYear(...args: unknown[]) { return JSON.stringify({ kind: 'year', args }); }

// Keep `dateKeyFor` available downstream for callers that compute the dateKey
// for a given Date.
export { dateKeyFor };
