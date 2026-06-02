import type { StorageAdapter } from './adapter';

export interface FileJSONAdapterConfig {
    bridgeUrl: string;
    dataDir: string;
    authToken?: string;
}

export function createFileJSONAdapter(config: FileJSONAdapterConfig): StorageAdapter {
    const { bridgeUrl, dataDir, authToken } = config;

    function buildUrl(storeName: string): string {
        const url = new URL(`/state/${storeName}`, bridgeUrl);
        url.searchParams.set('dataDir', dataDir);
        return url.toString();
    }

    function headers(): Record<string, string> {
        const h: Record<string, string> = {};
        if (authToken) h['x-bridge-token'] = authToken;
        return h;
    }

    return {
        getItem: async (name: string): Promise<string | null> => {
            try {
                const res = await fetch(buildUrl(name), { method: 'GET', headers: headers() });
                if (!res.ok) return null;
                return await res.text();
            } catch (e) {
                console.warn(`[FileJSONAdapter] getItem(${name}) failed:`, e);
                return null;
            }
        },
        setItem: async (name: string, value: string): Promise<void> => {
            try {
                await fetch(buildUrl(name), {
                    method: 'PUT',
                    headers: { ...headers(), 'Content-Type': 'text/plain' },
                    body: value,
                });
            } catch (e) {
                console.warn(`[FileJSONAdapter] setItem(${name}) failed:`, e);
            }
        },
        removeItem: async (name: string): Promise<void> => {
            try {
                await fetch(buildUrl(name), { method: 'DELETE', headers: headers() });
            } catch (e) {
                console.warn(`[FileJSONAdapter] removeItem(${name}) failed:`, e);
            }
        },
    };
}
