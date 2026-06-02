import type { StorageAdapter } from './adapter';

export const localStorageAdapter: StorageAdapter = {
    getItem: (name) => {
        try {
            return localStorage.getItem(name);
        } catch {
            return null;
        }
    },
    setItem: (name, value) => {
        try {
            localStorage.setItem(name, value);
        } catch (e) {
            console.warn('[Storage] Failed to save, localStorage might be full:', e);
        }
    },
    removeItem: (name) => {
        try {
            localStorage.removeItem(name);
        } catch {
            // Silently ignore — localStorage may be unavailable (e.g. private browsing)
        }
    },
};
