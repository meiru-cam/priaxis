import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { localStorageAdapter } from '../lib/storage/local-storage-adapter';
import { createStorageAdapter } from '../lib/storage/adapter';
import { createFileJSONAdapter } from '../lib/storage/file-json-adapter';

// ─── localStorage mock ──────────────────────────────────────────────────────
// vitest runs in Node.js — no browser localStorage. We provide a simple
// in-memory implementation on globalThis so the adapter can reach it.

function makeLocalStorageMock() {
    const store = new Map<string, string>();
    return {
        getItem: vi.fn((key: string) => store.get(key) ?? null),
        setItem: vi.fn((key: string, value: string) => { store.set(key, value); }),
        removeItem: vi.fn((key: string) => { store.delete(key); }),
        clear: () => store.clear(),
    };
}

// ─── localStorageAdapter ────────────────────────────────────────────────────

describe('localStorageAdapter', () => {
    let mockStorage: ReturnType<typeof makeLocalStorageMock>;

    beforeEach(() => {
        mockStorage = makeLocalStorageMock();
        Object.defineProperty(globalThis, 'localStorage', {
            value: mockStorage,
            writable: true,
            configurable: true,
        });
    });

    it('getItem returns null for a missing key', () => {
        expect(localStorageAdapter.getItem('missing')).toBeNull();
    });

    it('round-trips setItem + getItem', () => {
        localStorageAdapter.setItem('key', 'value');
        expect(localStorageAdapter.getItem('key')).toBe('value');
    });

    it('removeItem removes the key', () => {
        localStorageAdapter.setItem('key', 'value');
        localStorageAdapter.removeItem('key');
        expect(localStorageAdapter.getItem('key')).toBeNull();
    });

    it('setItem handles quota errors gracefully (no throw)', () => {
        mockStorage.setItem.mockImplementation(() => {
            throw new DOMException('QuotaExceededError');
        });
        expect(() => localStorageAdapter.setItem('key', 'value')).not.toThrow();
    });
});

// ─── createStorageAdapter ───────────────────────────────────────────────────

describe('createStorageAdapter', () => {
    beforeEach(() => {
        const mockStorage = makeLocalStorageMock();
        Object.defineProperty(globalThis, 'localStorage', {
            value: mockStorage,
            writable: true,
            configurable: true,
        });
        // Ensure no window.location side-effects bleed in from other tests
        if (typeof window !== 'undefined') {
            Object.defineProperty(window, 'location', {
                value: { search: '' },
                writable: true,
                configurable: true,
            });
        }
    });

    it('returns the localStorage adapter by default', () => {
        const adapter = createStorageAdapter();
        expect(adapter).toBe(localStorageAdapter);
    });

    it('returns the localStorage adapter when mode is "local"', () => {
        const adapter = createStorageAdapter('local');
        expect(adapter).toBe(localStorageAdapter);
    });

    it('returns a file adapter when mode is "file"', () => {
        const adapter = createStorageAdapter('file');
        expect(adapter).toHaveProperty('getItem');
        expect(adapter).toHaveProperty('setItem');
        expect(adapter).toHaveProperty('removeItem');
    });

    it('uses file adapter when ?storage=file is in the URL', () => {
        // Simulate the browser URL-param detection path by providing a window
        // object with the appropriate location.search value.
        Object.defineProperty(globalThis, 'window', {
            value: { location: { search: '?storage=file' } },
            writable: true,
            configurable: true,
        });
        // FileJSONAdapter is now real — calling with no args should trigger
        // isFileMode() via the URL param and return an adapter object.
        const adapter = createStorageAdapter();
        expect(adapter).toHaveProperty('getItem');
        expect(adapter).toHaveProperty('setItem');
        expect(adapter).toHaveProperty('removeItem');
    });
});

// ─── createFileJSONAdapter ───────────────────────────────────────────────────

describe('createFileJSONAdapter', () => {
    const BRIDGE_URL = 'http://localhost:3002';
    const DATA_DIR = './sandbox/test';
    const AUTH_TOKEN = 'test-token-abc';

    let originalFetch: typeof globalThis.fetch;

    beforeEach(() => {
        originalFetch = globalThis.fetch;
    });

    afterEach(() => {
        globalThis.fetch = originalFetch;
    });

    it('getItem fetches from the bridge and returns text on success', async () => {
        const payload = JSON.stringify({ state: { count: 1 } });
        globalThis.fetch = vi.fn().mockResolvedValue({
            ok: true,
            text: () => Promise.resolve(payload),
        });

        const adapter = createFileJSONAdapter({ bridgeUrl: BRIDGE_URL, dataDir: DATA_DIR });
        const result = await adapter.getItem('questStore');

        expect(result).toBe(payload);
        expect(globalThis.fetch).toHaveBeenCalledOnce();

        const [url, opts] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
        expect(url).toBe(`${BRIDGE_URL}/state/questStore?dataDir=${encodeURIComponent(DATA_DIR)}`);
        expect(opts.method).toBe('GET');
    });

    it('getItem returns null when the response is not ok (404)', async () => {
        globalThis.fetch = vi.fn().mockResolvedValue({ ok: false });

        const adapter = createFileJSONAdapter({ bridgeUrl: BRIDGE_URL, dataDir: DATA_DIR });
        const result = await adapter.getItem('missingStore');

        expect(result).toBeNull();
    });

    it('getItem returns null on network error', async () => {
        globalThis.fetch = vi.fn().mockRejectedValue(new Error('Network failure'));

        const adapter = createFileJSONAdapter({ bridgeUrl: BRIDGE_URL, dataDir: DATA_DIR });
        const result = await adapter.getItem('questStore');

        expect(result).toBeNull();
    });

    it('setItem sends a PUT request with correct URL and body', async () => {
        globalThis.fetch = vi.fn().mockResolvedValue({ ok: true });

        const adapter = createFileJSONAdapter({ bridgeUrl: BRIDGE_URL, dataDir: DATA_DIR });
        const payload = JSON.stringify({ state: { tasks: [] } });
        await adapter.setItem('taskStore', payload);

        expect(globalThis.fetch).toHaveBeenCalledOnce();
        const [url, opts] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
        expect(url).toBe(`${BRIDGE_URL}/state/taskStore?dataDir=${encodeURIComponent(DATA_DIR)}`);
        expect(opts.method).toBe('PUT');
        expect(opts.body).toBe(payload);
        expect(opts.headers['Content-Type']).toBe('text/plain');
    });

    it('removeItem sends a DELETE request with correct URL', async () => {
        globalThis.fetch = vi.fn().mockResolvedValue({ ok: true });

        const adapter = createFileJSONAdapter({ bridgeUrl: BRIDGE_URL, dataDir: DATA_DIR });
        await adapter.removeItem('taskStore');

        expect(globalThis.fetch).toHaveBeenCalledOnce();
        const [url, opts] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
        expect(url).toBe(`${BRIDGE_URL}/state/taskStore?dataDir=${encodeURIComponent(DATA_DIR)}`);
        expect(opts.method).toBe('DELETE');
    });

    it('includes the auth token header when authToken is provided', async () => {
        globalThis.fetch = vi.fn().mockResolvedValue({
            ok: true,
            text: () => Promise.resolve('{}'),
        });

        const adapter = createFileJSONAdapter({
            bridgeUrl: BRIDGE_URL,
            dataDir: DATA_DIR,
            authToken: AUTH_TOKEN,
        });
        await adapter.getItem('habitStore');

        const [, opts] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
        expect(opts.headers['x-bridge-token']).toBe(AUTH_TOKEN);
    });

    it('omits the auth token header when authToken is not provided', async () => {
        globalThis.fetch = vi.fn().mockResolvedValue({
            ok: true,
            text: () => Promise.resolve('{}'),
        });

        const adapter = createFileJSONAdapter({ bridgeUrl: BRIDGE_URL, dataDir: DATA_DIR });
        await adapter.getItem('habitStore');

        const [, opts] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
        expect(opts.headers['x-bridge-token']).toBeUndefined();
    });
});
