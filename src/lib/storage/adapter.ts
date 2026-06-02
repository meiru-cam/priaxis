import { localStorageAdapter } from './local-storage-adapter';
import { createFileJSONAdapter, type FileJSONAdapterConfig } from './file-json-adapter';

export interface StorageAdapter {
    getItem: (name: string) => string | null | Promise<string | null>;
    setItem: (name: string, value: string) => void | Promise<void>;
    removeItem: (name: string) => void | Promise<void>;
}

export type StorageMode = 'local' | 'file';

function resolveFileConfig(): FileJSONAdapterConfig {
    const defaults = { bridgeUrl: 'http://localhost:3002', dataDir: './sandbox/default' };
    if (typeof window === 'undefined') return defaults;
    const params = new URLSearchParams(window.location.search);
    return {
        bridgeUrl: params.get('bridgeUrl') || defaults.bridgeUrl,
        dataDir: params.get('dataDir') || defaults.dataDir,
    };
}

function isFileMode(mode?: StorageMode): boolean {
    if (mode === 'file') return true;
    if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        if (params.get('storage') === 'file') return true;
    }
    return false;
}

export function createStorageAdapter(mode?: StorageMode): StorageAdapter {
    if (isFileMode(mode)) {
        return createFileJSONAdapter(resolveFileConfig());
    }
    return localStorageAdapter;
}
