// src/services/system-monitor.ts
import { usePlannerStore } from '../stores/planner-store';
import { useUIStore } from '../stores/ui-store';
import { activityWatchService } from './activity-watch';

const DISTRACTION_DOMAINS = [
    'xiaohongshu.com',
    'twitter.com',
    'weibo.com',
    'bilibili.com',
    'youtube.com',
    'netflix.com'
];

import { BRIDGE_URL, BRIDGE_TOKEN, bridgeHeaders } from '../lib/bridge';

class SystemMonitorService {
    private intervalId: ReturnType<typeof setInterval> | null = null;
    private isRunning = false;
    private lastInterventionTime = 0;
    private awFailCount = 0; // Back off on repeated AW failures
    private readonly AW_RETRY_INTERVAL = 10; // Retry every 10 checks (~10 min)

    // Only interrupt once every 5 minutes to avoid spamming
    private readonly INTERVENTION_COOLDOWN_MS = 5 * 60 * 1000;

    start() {
        if (this.isRunning) return;
        this.isRunning = true;
        this.awFailCount = 0;

        // Check every minute
        this.intervalId = setInterval(() => this.checkSystemContent(), 60 * 1000);
        console.log('[SystemMonitor] Started polling for distractions');
    }

    stop() {
        if (this.intervalId) clearInterval(this.intervalId);
        this.isRunning = false;
        console.log('[SystemMonitor] Stopped polling');
    }

    private async checkSystemContent() {
        // Back off on AW failures but retry every AW_RETRY_INTERVAL checks
        if (this.awFailCount > 0 && this.awFailCount % this.AW_RETRY_INTERVAL !== 0) {
            this.awFailCount++;
            return;
        }
        try {
            const isAwRunning = await activityWatchService.checkConnection();
            if (!isAwRunning) {
                this.awFailCount++;
                return;
            }
            this.awFailCount = 0; // AW is back — reset

            const now = new Date();
            // Look at the last minute
            const oneMinuteAgo = new Date(now.getTime() - 60 * 1000);

            const webEvents = await activityWatchService.getWebEvents(oneMinuteAgo.toISOString(), now.toISOString());

            let isDistracted = false;
            let distractedUrl = '';

            // Check if user spent significant time (> 20 seconds) on a distraction in the last minute
            for (const ev of webEvents) {
                const url = ev.data.url?.toLowerCase() || '';
                if (ev.duration >= 20 && DISTRACTION_DOMAINS.some(d => url.includes(d))) {
                    isDistracted = true;
                    distractedUrl = url;
                    break;
                }
            }

            if (isDistracted) {
                // Check game state via Planner Store (MonitorEngine sets this)
                const plannerStatus = usePlannerStore.getState().healthMetrics?.overallStatus || 'green';

                // If they are distracted AND their status is yellow or red, intervene!
                if (plannerStatus === 'yellow' || plannerStatus === 'red') {
                    this.triggerIntervention(plannerStatus, distractedUrl);
                }
            }

        } catch (e) {
            console.error('[SystemMonitor] check failed:', e);
        }
    }

    private async triggerIntervention(status: 'yellow' | 'red', url: string) {
        if (!BRIDGE_TOKEN) {
            console.warn('[SystemMonitor] No bridge token found — skipping bridge call');
            return;
        }

        const now = Date.now();
        if (now - this.lastInterventionTime < this.INTERVENTION_COOLDOWN_MS) {
            return; // Cooldown
        }

        this.lastInterventionTime = now;

        // Choose message severity based on status
        const isZh = (useUIStore.getState().language || 'en') === 'zh';
        const message = status === 'red'
            ? (isZh
                ? `严重警告：你的主线任务即将逾期或严重落后，请立即关闭网页，回到正轨！`
                : `Critical: Your main quest is overdue or falling severely behind. Close this tab and get back on track!`)
            : (isZh
                ? `注意：检测到你在浏览无关网页。你还有任务未完成，AI 助手建议你重新专注。`
                : `Notice: You appear to be browsing off-task. You have unfinished tasks — the AI coach suggests refocusing.`);

        console.log('[SystemMonitor] Triggering system intervention...', { status, url });

        try {
            await fetch(`${BRIDGE_URL}/system/intervene`, {
                method: 'POST',
                headers: bridgeHeaders(),
                body: JSON.stringify({
                    message,
                    title: isZh ? 'Priaxis AI 强力提醒' : 'Priaxis AI Reminder',
                    buttonText: isZh ? '我这就去干活' : 'I\'ll get to work'
                })
            });
        } catch (e) {
            console.error('[SystemMonitor] Failed to call bridge /intervene', e);
        }
    }
}

export const systemMonitor = new SystemMonitorService();
