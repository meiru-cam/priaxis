import React, { useEffect, useState } from 'react';
import styled from 'styled-components';
import type { AWEvent } from '../../../services/activity-watch';
import { activityWatchService } from '../../../services/activity-watch';
import { useTranslation } from '../../../lib/i18n/useTranslation';
import type { TranslationKey } from '../../../lib/i18n/translations';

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

const ErrorMsg = styled.div`
  color: ${({ theme }) => theme.colors.status.danger.text};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  margin-bottom: 8px;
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

type UsageKey = 'paper' | 'video' | 'entertainment' | 'social' | 'dev' | 'apps' | 'idle' | 'other';

interface UsageDataItem {
    usageKey: UsageKey;
    label: string;
    value: number;
    color: string;
}

const usageColors: Record<UsageKey, string> = {
    paper: '#3b82f6',
    video: '#f59e0b',
    entertainment: '#f97316',
    social: '#ef4444',
    dev: '#10b981',
    apps: '#8b5cf6',
    idle: '#94a3b8',
    other: '#ec4899',
};

const usageLabelKeys: Record<UsageKey, TranslationKey> = {
    paper: 'daily.aw_chart.category.paper',
    video: 'daily.aw_chart.category.video',
    entertainment: 'daily.aw_chart.category.entertainment',
    social: 'daily.aw_chart.category.social',
    dev: 'daily.aw_chart.category.dev',
    apps: 'daily.aw_chart.category.apps',
    idle: 'daily.aw_chart.category.idle',
    other: 'daily.aw_chart.category.other',
};

const browserAppKeywords = ['chrome', 'safari', 'edge', 'firefox', 'arc', 'browser'];
const devAppKeywords = ['cursor', 'code', 'vscode', 'terminal', 'iterm', 'pycharm', 'intellij', 'xcode', 'webstorm', 'antigravity'];
const appProductivityKeywords = ['notion', 'obsidian', 'word', 'excel', 'powerpoint', 'preview', 'pages', 'keynote'];
const paperAppKeywords = ['prism'];
const socialAppKeywords = ['wechat', 'weixin', '微信', 'qq', 'discord', 'slack', 'telegram', 'whatsapp'];
const idleAppKeywords = ['loginwindow', 'screensaver', 'screen saver'];

const toLower = (v: string | undefined) => (v || '').toLowerCase();

const overlapMs = (startA: number, endA: number, startB: number, endB: number): number => {
    const start = Math.max(startA, startB);
    const end = Math.min(endA, endB);
    return Math.max(0, end - start);
};

const getEventMinutesInRange = (
    event: AWEvent,
    rangeStartMs: number,
    rangeEndMs: number
): number => {
    const startMs = Date.parse(event.timestamp);
    const rawDuration = Number(event.duration) || 0;
    if (!Number.isFinite(startMs) || !Number.isFinite(rawDuration) || rawDuration <= 0) return 0;

    const durationMs = rawDuration > 10_000 ? rawDuration : rawDuration * 1000;
    const endMs = startMs + durationMs;
    const inRangeMs = overlapMs(startMs, endMs, rangeStartMs, rangeEndMs);
    return inRangeMs / 60_000;
};

const classifyWebEvent = (event: AWEvent): UsageKey => {
    const url = toLower(event.data.url);
    const title = toLower(event.data.title);
    const text = `${url} ${title}`;

    if (
        text.includes('arxiv.org') ||
        text.includes('overleaf.com') ||
        text.includes('scholar.google.') ||
        text.includes('semanticscholar.org') ||
        text.includes('emergentmind.com') ||
        text.includes('emergentmind')
    ) return 'paper';

    if (
        text.includes('youtube.com') ||
        text.includes('youtu.be') ||
        text.includes('bilibili.com') ||
        text.includes('xiaohongshu.com') ||
        text.includes('disneyplus.com') ||
        text.includes('disney.com') ||
        text.includes('iyf.tv') ||
        text.includes('iyf') ||
        text.includes('netflix.com') ||
        text.includes('vimeo.com') ||
        text.includes('twitch.tv')
    ) return text.includes('xiaohongshu.com') ? 'entertainment' : 'video';

    if (
        text.includes('x.com') ||
        text.includes('twitter.com') ||
        text.includes('instagram.com') ||
        text.includes('facebook.com') ||
        text.includes('reddit.com')
    ) return 'social';

    if (
        text.includes('weibo.com') ||
        text.includes('douban.com') ||
        text.includes('jjwxc.net')
    ) return 'entertainment';

    if (
        text.includes('github.com') ||
        text.includes('gitlab.com') ||
        text.includes('docs.') ||
        text.includes('readthedocs')
    ) return 'dev';

    return 'other';
};

const classifyWindowApp = (event: AWEvent): UsageKey => {
    const app = toLower(event.data.app);
    if (!app) return 'apps';
    if (idleAppKeywords.some(k => app.includes(k))) return 'idle';
    if (paperAppKeywords.some(k => app.includes(k))) return 'paper';
    if (browserAppKeywords.some(k => app.includes(k))) return 'other';
    if (socialAppKeywords.some(k => app.includes(k))) return 'social';
    if (devAppKeywords.some(k => app.includes(k))) return 'dev';
    if (appProductivityKeywords.some(k => app.includes(k))) return 'apps';
    return 'apps';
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

interface ActivityWatchUsageChartProps {
    embedded?: boolean;
    hideHeader?: boolean;
    onTotalMinutesChange?: (minutes: number) => void;
}

export const ActivityWatchUsageChart: React.FC<ActivityWatchUsageChartProps> = ({
    embedded = false,
    hideHeader = false,
    onTotalMinutesChange,
}) => {
    const { t } = useTranslation();
    const [data, setData] = useState<UsageDataItem[]>([]);
    const [awRunning, setAwRunning] = useState(true);
    const [lastSync, setLastSync] = useState<Date | null>(null);
    const [totalMinutes, setTotalMinutes] = useState(0);
    const [hover, setHover] = useState<{ item: UsageDataItem; x: number; y: number } | null>(null);

    useEffect(() => {
        let mounted = true;

        const loadData = async () => {
            const isRunning = await activityWatchService.checkConnection();
            if (!mounted) return;
            setAwRunning(isRunning);

            if (!isRunning) {
                setData([]);
                setTotalMinutes(0);
                onTotalMinutesChange?.(0);
                return;
            }

            const now = new Date();
            const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            const rangeStartMs = startOfDay.getTime();
            const rangeEndMs = now.getTime();
            const rangeTotalMinutes = Math.max(0, (rangeEndMs - rangeStartMs) / 60_000);

            const [webEvents, windowEvents, afkEvents] = await Promise.all([
                activityWatchService.getWebEvents(startOfDay.toISOString(), now.toISOString()),
                activityWatchService.getWindowEvents(startOfDay.toISOString(), now.toISOString()),
                activityWatchService.getAFKEvents(startOfDay.toISOString(), now.toISOString()),
            ]);

            const usageMinutes: Record<UsageKey, number> = {
                paper: 0, video: 0, entertainment: 0, social: 0,
                dev: 0, apps: 0, idle: 0, other: 0,
            };

            webEvents.forEach((event) => {
                const key = classifyWebEvent(event);
                usageMinutes[key] += getEventMinutesInRange(event, rangeStartMs, rangeEndMs);
            });

            windowEvents.forEach((event) => {
                const key = classifyWindowApp(event);
                if (key !== 'other' && key !== 'idle') {
                    usageMinutes[key] += getEventMinutesInRange(event, rangeStartMs, rangeEndMs);
                }
            });

            afkEvents.forEach((event) => {
                if (toLower(event.data.status) === 'afk') {
                    usageMinutes.idle += getEventMinutesInRange(event, rangeStartMs, rangeEndMs);
                }
            });

            const activeKeys: UsageKey[] = ['paper', 'video', 'entertainment', 'social', 'dev', 'apps', 'other'];
            const activeTotal = activeKeys.reduce((sum, key) => sum + usageMinutes[key], 0);
            usageMinutes.idle = Math.min(usageMinutes.idle, Math.max(0, rangeTotalMinutes - activeTotal));

            (Object.keys(usageMinutes) as UsageKey[]).forEach((key) => {
                usageMinutes[key] = Math.min(usageMinutes[key], rangeTotalMinutes);
            });

            const chartData: UsageDataItem[] = (Object.keys(usageMinutes) as UsageKey[])
                .filter((key) => usageMinutes[key] > 0 && key !== 'idle')
                .map((key) => ({
                    usageKey: key,
                    label: t(usageLabelKeys[key]) || key,
                    value: Math.round(usageMinutes[key]),
                    color: usageColors[key],
                }))
                .sort((a, b) => b.value - a.value);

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
    }, [onTotalMinutesChange, t]);

    const total = data.reduce((s, d) => s + d.value, 0);
    const handleMouseMove = (item: UsageDataItem, e: React.MouseEvent) => {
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
                    <Title>{t('daily.aw_chart.title')}</Title>
                    <HeaderMeta>
                        <TotalHours>{t('daily.chart.total_hours', { hours: (totalMinutes / 60).toFixed(1) })}</TotalHours>
                        {lastSync && <LastSync>{t('daily.chart.sync')}: {lastSync.toLocaleTimeString()}</LastSync>}
                    </HeaderMeta>
                </Header>
            )}

            {!awRunning && (
                <ErrorMsg>{t('daily.aw_chart.offline')}</ErrorMsg>
            )}

            {data.length === 0 ? (
                <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }}>
                    {t('daily.aw_chart.no_data')}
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
                            <div className="tip-name" style={{ color: hover.item.color }}>{hover.item.label}</div>
                            <div className="tip-value">{hover.item.value} {t('daily.chart.minutes')}</div>
                        </PieTooltip>
                    )}
                </ChartBody>
            )}
        </ChartContainer>
    );
};
