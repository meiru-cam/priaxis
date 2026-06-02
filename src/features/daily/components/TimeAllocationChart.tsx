import React, { useCallback, useEffect, useState } from 'react';
import styled, { useTheme } from 'styled-components';
import { getCategoryColor } from '../../../lib/category-colors';
import { useGameStore } from '../../../stores/game-store';
import { selectTasks, selectArchivedTasks, selectQuests, selectActiveSeasons, selectCategories, selectHabits } from '../../../stores/selectors';
import { useTranslation } from '../../../lib/i18n/useTranslation';
import { getLocalizedCategoryName } from '../../../lib/i18n/category-utils';
import type { CustomTask } from '../../../types/task';
import { EFFORT_MINUTES } from '../../../constants/task';

interface ChartDataItem {
    name: string;
    value: number;
    color: string;
}

const ChartContainer = styled.div<{ $embedded?: boolean }>`
  width: 100%;
  height: ${({ $embedded }) => ($embedded ? '220px' : '260px')};
  box-sizing: border-box;
  min-width: 0;
  background: ${({ theme, $embedded }) => ($embedded ? 'transparent' : theme.colors.bg.secondary)};
  border: ${({ theme, $embedded }) => ($embedded ? 'none' : `1px solid ${theme.colors.border.secondary}`)};
  border-radius: ${({ $embedded }) => ($embedded ? '0' : '12px')};
  padding: ${({ $embedded }) => ($embedded ? '0' : '16px')};
  display: flex;
  flex-direction: column;
  overflow: hidden;
`;

const Header = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
`;

const Title = styled.h3`
  font-size: ${({ theme }) => theme.typography.sizes.lg};
  font-weight: 600;
  color: ${({ theme }) => theme.colors.text.primary};
  margin: 0;
`;

const LastSync = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

const HeaderMeta = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
`;

const TotalHours = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.secondary};
  font-weight: 600;
`;

const ChartBody = styled.div`
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
`;

const SvgWrap = styled.div`
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
`;

const PieTooltip = styled.div`
  position: absolute;
  pointer-events: none;
  background: ${({ theme }) => theme.colors.bg.tertiary};
  border: 1px solid ${({ theme }) => theme.colors.border.secondary};
  border-radius: 8px;
  padding: 6px 10px;
  box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
  white-space: nowrap;
  z-index: 10;
  font-size: ${({ theme }) => theme.typography.sizes.sm};

  .tip-name { font-weight: 600; }
  .tip-value { color: ${({ theme }) => theme.colors.text.secondary}; font-size: ${({ theme }) => theme.typography.sizes.sm}; margin-top: 2px; }
`;


const toLocalDateKey = (date: Date): string => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

const isSameLocalDay = (iso: string | undefined, dayKey: string): boolean => {
    if (!iso) return false;
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return false;
    return toLocalDateKey(date) === dayKey;
};

// SVG donut chart helpers
const SIZE = 180;
const CX = SIZE / 2;
const CY = SIZE / 2;
const OUTER_R = 66;
const INNER_R = 43;
const GAP_DEG = 3;

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeArc(innerR: number, outerR: number, startAngle: number, endAngle: number): string {
    if (endAngle - startAngle >= 359.99) {
        // Full circle — use two half-arcs to avoid SVG degenerate arc
        const mid = startAngle + 180;
        return describeArc(innerR, outerR, startAngle, mid) + ' ' + describeArc(innerR, outerR, mid, endAngle);
    }
    const largeArc = endAngle - startAngle > 180 ? 1 : 0;
    const os = polarToCartesian(CX, CY, outerR, startAngle);
    const oe = polarToCartesian(CX, CY, outerR, endAngle);
    const is_ = polarToCartesian(CX, CY, innerR, endAngle);
    const ie = polarToCartesian(CX, CY, innerR, startAngle);
    return [
        `M ${os.x} ${os.y}`,
        `A ${outerR} ${outerR} 0 ${largeArc} 1 ${oe.x} ${oe.y}`,
        `L ${is_.x} ${is_.y}`,
        `A ${innerR} ${innerR} 0 ${largeArc} 0 ${ie.x} ${ie.y}`,
        'Z',
    ].join(' ');
}

interface TimeAllocationChartProps {
    embedded?: boolean;
    hideHeader?: boolean;
    onTotalMinutesChange?: (minutes: number) => void;
}

export const TimeAllocationChart: React.FC<TimeAllocationChartProps> = ({
    embedded = false,
    hideHeader = false,
    onTotalMinutesChange,
}) => {
    const theme = useTheme();
    const [data, setData] = useState<ChartDataItem[]>([]);
    const [lastSync, setLastSync] = useState<Date | null>(null);
    const [totalMinutes, setTotalMinutes] = useState(0);
    const [hover, setHover] = useState<{ item: ChartDataItem; x: number; y: number } | null>(null);

    const customTasks = useGameStore(selectTasks);
    const archivedTasks = useGameStore(selectArchivedTasks);
    const habits = useGameStore(selectHabits);
    const activeSeasons = useGameStore(selectActiveSeasons);
    const mainQuests = useGameStore(selectQuests);
    const categories = useGameStore(selectCategories);
    const { t, language } = useTranslation();

    const localizedCategoryName = useCallback(
        (categoryId: string) => getLocalizedCategoryName(categoryId, language, categories, t),
        [language, categories, t]
    );

    useEffect(() => {
        let mounted = true;

        const loadData = async () => {
            const today = toLocalDateKey(new Date());
            const categoryTimeMap: Record<string, number> = {};
            let otherTime = 0;

            const addTime = (categoryId: string | undefined, duration: number) => {
                if (categoryId) {
                    categoryTimeMap[categoryId] = (categoryTimeMap[categoryId] || 0) + duration;
                } else {
                    otherTime += duration;
                }
            };

            const completedToday = customTasks.filter(t => t.status === 'completed' && isSameLocalDay(t.completedAt, today));
            const archivedCompletedToday = archivedTasks.filter(t => t.status === 'completed' && isSameLocalDay(t.completedAt, today));
            const completedTaskMap = new Map<string, CustomTask>();
            archivedCompletedToday.forEach((task) => completedTaskMap.set(task.id, task));
            completedToday.forEach((task) => completedTaskMap.set(task.id, task));
            const completedTaskPool = Array.from(completedTaskMap.values());

            const resolveSeasonIdForTask = (task: CustomTask): string | undefined => {
                if (task.linkType === 'none') return undefined;
                if (task.seasonId) return task.seasonId;
                if (task.linkedSeasonId) return task.linkedSeasonId;

                if (task.linkedMainQuestId) {
                    const linkedQuest = mainQuests.find(q => q.id === task.linkedMainQuestId);
                    if (linkedQuest?.seasonId) return linkedQuest.seasonId;
                }

                return undefined;
            };

            completedTaskPool.forEach(task => {
                const duration = task.actualCosts?.time || task.estimatedCosts?.time || EFFORT_MINUTES[task.effort] || 30;
                const resolvedSeasonId = resolveSeasonIdForTask(task);
                const season = resolvedSeasonId ? activeSeasons.find(s => s.id === resolvedSeasonId) : undefined;
                addTime(season?.category, duration);
            });

            habits.forEach(habit => {
                const history = habit.completionHistory[today];
                if (history && history.count > 0 && habit.effort) {
                    const duration = history.count * EFFORT_MINUTES[habit.effort];
                    const season = habit.seasonId ? activeSeasons.find(s => s.id === habit.seasonId) : undefined;
                    addTime(season?.category, duration);
                }
            });

            const chartData: ChartDataItem[] = [];
            Object.entries(categoryTimeMap).forEach(([categoryId, time]) => {
                if (time > 0) {
                    const customCategory = categories.find((c) => c.id === categoryId);
                    chartData.push({
                        name: localizedCategoryName(categoryId),
                        value: Math.round(time),
                        color: customCategory?.color || getCategoryColor(theme, categoryId)
                    });
                }
            });

            if (otherTime > 0) {
                chartData.push({
                    name: t('daily.chart.other'),
                    value: Math.round(otherTime),
                    color: theme.colors.text.secondary
                });
            }

            if (mounted) {
                setData(chartData);
                const computedTotalMinutes = chartData.reduce((sum, item) => sum + (item.value || 0), 0);
                setTotalMinutes(computedTotalMinutes);
                onTotalMinutesChange?.(computedTotalMinutes);
                setLastSync(new Date());
            }
        };

        loadData();
        const interval = setInterval(loadData, 5 * 60 * 1000);

        return () => {
            mounted = false;
            clearInterval(interval);
        };
    }, [customTasks, archivedTasks, habits, activeSeasons, mainQuests, categories, language, onTotalMinutesChange, localizedCategoryName, t]);

    const total = data.reduce((s, d) => s + d.value, 0);
    const handleMouseMove = (item: ChartDataItem, e: React.MouseEvent) => {
        const rect = (e.currentTarget as SVGElement).closest('div')?.getBoundingClientRect();
        if (!rect) return;
        setHover({ item, x: e.clientX - rect.left + 12, y: e.clientY - rect.top - 10 });
    };

    const renderDonut = () => {
        const gap = data.length > 1 ? GAP_DEG : 0;
        let cumAngle = 0;

        return data.map((item, i) => {
            const sweep = (item.value / total) * 360;
            const start = cumAngle + gap / 2;
            const end = cumAngle + sweep - gap / 2;
            cumAngle += sweep;
            if (end <= start) return null;
            return (
                <path
                    key={i}
                    d={describeArc(INNER_R, OUTER_R, start, end)}
                    fill={item.color}
                    onMouseMove={(e) => handleMouseMove(item, e)}
                    onMouseLeave={() => setHover(null)}
                    style={{ cursor: 'pointer' }}
                />
            );
        });
    };

    return (
        <ChartContainer $embedded={embedded}>
            {!hideHeader && (
                <Header>
                    <Title>{t('daily.chart.title')}</Title>
                    <HeaderMeta>
                        <TotalHours>{t('daily.chart.total_hours', { hours: (totalMinutes / 60).toFixed(1) })}</TotalHours>
                        {lastSync && <LastSync>{t('daily.chart.sync')}: {lastSync.toLocaleTimeString()}</LastSync>}
                    </HeaderMeta>
                </Header>
            )}

            {data.length === 0 ? (
                <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }}>
                    {t('daily.chart.no_data')}
                </div>
            ) : (
                <ChartBody>
                    <SvgWrap>
                        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} style={{ width: '100%', maxWidth: SIZE, maxHeight: '100%' }}>
                            {renderDonut()}
                        </svg>
                    </SvgWrap>
                    {hover && (
                        <PieTooltip style={{ left: hover.x, top: hover.y }}>
                            <div className="tip-name" style={{ color: hover.item.color }}>{hover.item.name}</div>
                            <div className="tip-value">{hover.item.value} {t('daily.chart.minutes')}</div>
                        </PieTooltip>
                    )}
                </ChartBody>
            )}
        </ChartContainer>
    );
};
