// src/lib/activity-watch-analyzer.ts
//
// Analyzes raw ActivityWatch events into structured sprint/pattern data.
// Category classification mirrors ActivityWatchUsageChart.tsx.

export type UsageCategory = 'paper' | 'video' | 'entertainment' | 'social' | 'dev' | 'apps' | 'idle' | 'other';

export interface AWEvent {
    id: number;
    timestamp: string;
    duration: number;
    data: {
        app?: string;
        title?: string;
        url?: string;
        status?: string;
    };
}

export interface Sprint {
    start: Date;
    end: Date;
    durationMinutes: number;
    category: UsageCategory;
}

export interface HourlyProductivity {
    hour: number;
    productiveMinutes: number;
}

export interface AWAnalysis {
    categories: Record<string, number>;
    sprints: Sprint[];
    peakHours: HourlyProductivity[];
    totalActiveMinutes: number;
    totalIdleMinutes: number;
}

// ---------------------------------------------------------------------------
// Classification constants (mirrors ActivityWatchUsageChart.tsx)
// ---------------------------------------------------------------------------

const BROWSER_APPS = ['chrome', 'safari', 'edge', 'firefox', 'arc', 'browser'];
const DEV_APPS = ['cursor', 'code', 'vscode', 'terminal', 'iterm', 'pycharm', 'intellij', 'xcode', 'webstorm', 'antigravity'];
const PRODUCTIVITY_APPS = ['notion', 'obsidian', 'word', 'excel', 'powerpoint', 'preview', 'pages', 'keynote'];
const PAPER_APPS = ['prism'];
const SOCIAL_APPS = ['wechat', 'weixin', '微信', 'qq', 'discord', 'slack', 'telegram', 'whatsapp'];
const IDLE_APPS = ['loginwindow', 'screensaver', 'screen saver'];

const WEB_RULES = {
    paper: ['arxiv', 'overleaf.com', 'scholar.google.', 'semanticscholar.org', 'emergentmind'],
    video: ['youtube.com', 'youtu.be', 'bilibili.com', 'netflix.com', 'vimeo.com', 'twitch.tv', 'disneyplus.com'],
    entertainment: ['xiaohongshu.com', 'weibo.com', 'douban.com', 'jjwxc.net'],
    social: ['x.com', 'twitter.com', 'instagram.com', 'facebook.com', 'reddit.com'],
    dev: ['github.com', 'gitlab.com', 'docs.', 'readthedocs'],
} as const;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const toLower = (v: string | undefined): string => (v ?? '').toLowerCase();

/** If duration looks like milliseconds (>100000), convert to seconds. */
export function normalizeDuration(duration: number): number {
    return duration > 100_000 ? duration / 1000 : duration;
}

// ---------------------------------------------------------------------------
// Classification
// ---------------------------------------------------------------------------

export function classifyWebEvent(event: AWEvent): UsageCategory {
    const url = toLower(event.data.url);
    const title = toLower(event.data.title);
    const text = `${url} ${title}`;

    if (WEB_RULES.paper.some(kw => text.includes(kw))) return 'paper';

    // xiaohongshu is entertainment even though it could match video rules
    if (text.includes('xiaohongshu.com')) return 'entertainment';

    if (WEB_RULES.video.some(kw => text.includes(kw))) return 'video';
    if (WEB_RULES.entertainment.some(kw => text.includes(kw))) return 'entertainment';
    if (WEB_RULES.social.some(kw => text.includes(kw))) return 'social';
    if (WEB_RULES.dev.some(kw => text.includes(kw))) return 'dev';

    return 'other';
}

export function classifyWindowEvent(event: AWEvent): UsageCategory {
    const app = toLower(event.data.app);
    if (!app) return 'apps';

    if (IDLE_APPS.some(k => app.includes(k))) return 'idle';
    if (PAPER_APPS.some(k => app.includes(k))) return 'paper';
    if (SOCIAL_APPS.some(k => app.includes(k))) return 'social';
    if (DEV_APPS.some(k => app.includes(k))) return 'dev';
    if (PRODUCTIVITY_APPS.some(k => app.includes(k))) return 'apps';
    if (BROWSER_APPS.some(k => app.includes(k))) return 'other';

    return 'apps';
}

// ---------------------------------------------------------------------------
// Sprint detection
// ---------------------------------------------------------------------------

const PRODUCTIVE_CATEGORIES: UsageCategory[] = ['dev', 'paper', 'apps'];
const MAX_GAP_MS = 5 * 60 * 1000; // 5 minutes
const MIN_SPRINT_MINUTES = 10;

export function detectSprints(events: AWEvent[]): Sprint[] {
    // Only productive events, sorted by timestamp
    const productive = events
        .map(e => {
            const category = classifyWindowEvent(e);
            const startMs = Date.parse(e.timestamp);
            const durationSec = normalizeDuration(Number(e.duration) || 0);
            return { category, startMs, durationMs: durationSec * 1000 };
        })
        .filter(e => PRODUCTIVE_CATEGORIES.includes(e.category) && Number.isFinite(e.startMs) && e.durationMs > 0)
        .sort((a, b) => a.startMs - b.startMs);

    const sprints: Sprint[] = [];
    if (productive.length === 0) return sprints;

    let sprintStart = productive[0].startMs;
    let sprintEnd = productive[0].startMs + productive[0].durationMs;
    let sprintCategory = productive[0].category;

    for (let i = 1; i < productive.length; i++) {
        const ev = productive[i];
        const gap = ev.startMs - sprintEnd;

        if (gap <= MAX_GAP_MS) {
            // Extend current sprint
            const evEnd = ev.startMs + ev.durationMs;
            if (evEnd > sprintEnd) sprintEnd = evEnd;
        } else {
            // Emit current sprint if long enough
            const durationMinutes = (sprintEnd - sprintStart) / 60_000;
            if (durationMinutes >= MIN_SPRINT_MINUTES) {
                sprints.push({
                    start: new Date(sprintStart),
                    end: new Date(sprintEnd),
                    durationMinutes,
                    category: sprintCategory,
                });
            }
            // Start new sprint
            sprintStart = ev.startMs;
            sprintEnd = ev.startMs + ev.durationMs;
            sprintCategory = ev.category;
        }
    }

    // Emit final sprint
    const durationMinutes = (sprintEnd - sprintStart) / 60_000;
    if (durationMinutes >= MIN_SPRINT_MINUTES) {
        sprints.push({
            start: new Date(sprintStart),
            end: new Date(sprintEnd),
            durationMinutes,
            category: sprintCategory,
        });
    }

    return sprints;
}

// ---------------------------------------------------------------------------
// Peak hours
// ---------------------------------------------------------------------------

export function computePeakHours(events: AWEvent[]): HourlyProductivity[] {
    const minutesByHour: number[] = Array(24).fill(0) as number[];

    for (const ev of events) {
        const category = classifyWindowEvent(ev);
        if (!PRODUCTIVE_CATEGORIES.includes(category)) continue;

        const startMs = Date.parse(ev.timestamp);
        if (!Number.isFinite(startMs)) continue;

        const durationSec = normalizeDuration(Number(ev.duration) || 0);
        if (durationSec <= 0) continue;

        const hour = new Date(startMs).getHours();
        minutesByHour[hour] = (minutesByHour[hour] ?? 0) + durationSec / 60;
    }

    return minutesByHour.map((productiveMinutes, hour) => ({ hour, productiveMinutes }));
}

// ---------------------------------------------------------------------------
// Main export
// ---------------------------------------------------------------------------

export function analyzeActivityWatch(
    windowEvents: AWEvent[],
    webEvents: AWEvent[],
    afkEvents: AWEvent[],
): AWAnalysis {
    const minutes: Record<UsageCategory, number> = {
        paper: 0,
        video: 0,
        entertainment: 0,
        social: 0,
        dev: 0,
        apps: 0,
        idle: 0,
        other: 0,
    };

    // Classify web events first
    for (const ev of webEvents) {
        const cat = classifyWebEvent(ev);
        const durationSec = normalizeDuration(Number(ev.duration) || 0);
        if (durationSec > 0) {
            minutes[cat] += durationSec / 60;
        }
    }

    // Classify window events — skip browser apps to avoid double-counting
    for (const ev of windowEvents) {
        const cat = classifyWindowEvent(ev);
        if (cat === 'other') continue; // browser apps map to 'other' in classifyWindowEvent
        const durationSec = normalizeDuration(Number(ev.duration) || 0);
        if (durationSec > 0) {
            minutes[cat] += durationSec / 60;
        }
    }

    // Sum idle from AFK events
    for (const ev of afkEvents) {
        if (toLower(ev.data.status) === 'afk') {
            const durationSec = normalizeDuration(Number(ev.duration) || 0);
            if (durationSec > 0) {
                minutes.idle += durationSec / 60;
            }
        }
    }

    // Round all category values
    const categories: Record<string, number> = {};
    for (const key of Object.keys(minutes) as UsageCategory[]) {
        categories[key] = Math.round(minutes[key]);
    }

    const totalIdleMinutes = categories['idle'] ?? 0;
    const totalActiveMinutes = (Object.keys(categories) as UsageCategory[])
        .filter(k => k !== 'idle')
        .reduce((sum, k) => sum + (categories[k] ?? 0), 0);

    const sprints = detectSprints(windowEvents);
    const peakHours = computePeakHours(windowEvents);

    return {
        categories,
        sprints,
        peakHours,
        totalActiveMinutes,
        totalIdleMinutes,
    };
}
