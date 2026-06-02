// src/services/activity-watch.ts
import axios from 'axios';

const AW_BASE_URL = `/api/aw/0`;

export interface AWEvent {
    id: number;
    timestamp: string;
    duration: number; // in seconds
    data: {
        app?: string;
        title?: string;
        url?: string;
        aud?: string;
        status?: string;
    };
}

type AWBucketMap = Record<string, unknown>;

/**
 * Fetch events from all buckets matching a prefix and merge them.
 * Handles hostname changes (e.g. MBP.lan → MacBook-Pro.local).
 */
async function fetchEventsFromAllBuckets(
    buckets: AWBucketMap,
    prefix: string,
    startTime: string,
    endTime: string,
): Promise<AWEvent[]> {
    const matchingIds = Object.keys(buckets).filter(id => id.startsWith(prefix));
    if (matchingIds.length === 0) return [];

    const results = await Promise.all(
        matchingIds.map(async (bucketId) => {
            const res = await axios.get(
                `${AW_BASE_URL}/buckets/${encodeURIComponent(bucketId)}/events`,
                { params: { start: startTime, end: endTime } },
            );
            return Array.isArray(res.data) ? (res.data as AWEvent[]) : [];
        }),
    );
    return results.flat();
}

/**
 * Service to interact with local ActivityWatch server
 */
export const activityWatchService = {
    async getBuckets(): Promise<AWBucketMap> {
        const res = await axios.get(`${AW_BASE_URL}/buckets/?t=${Date.now()}`);
        return (res.data as AWBucketMap) || {};
    },

    async checkConnection(): Promise<boolean> {
        try {
            await axios.get(`${AW_BASE_URL}/info?t=${Date.now()}`, { timeout: 2000 });
            return true;
        } catch {
            return false;
        }
    },

    async getWindowEvents(startTime: string, endTime: string): Promise<AWEvent[]> {
        try {
            const buckets = await this.getBuckets();
            return await fetchEventsFromAllBuckets(buckets, 'aw-watcher-window_', startTime, endTime);
        } catch (e) {
            console.error('AW Window Event Fetch Error:', e);
            return [];
        }
    },

    async getWebEvents(startTime: string, endTime: string): Promise<AWEvent[]> {
        try {
            const buckets = await this.getBuckets();
            return await fetchEventsFromAllBuckets(buckets, 'aw-watcher-web-', startTime, endTime);
        } catch (e) {
            console.error('AW Web Event Fetch Error:', e);
            return [];
        }
    },

    async getAFKEvents(startTime: string, endTime: string): Promise<AWEvent[]> {
        try {
            const buckets = await this.getBuckets();
            return await fetchEventsFromAllBuckets(buckets, 'aw-watcher-afk_', startTime, endTime);
        } catch (e) {
            console.error('AW AFK Event Fetch Error:', e);
            return [];
        }
    }
};
