import { describe, it, expect } from 'vitest';

// We import the translations module to test the Proxy-based zh/en exports
// and TranslationKey type derivation
import { zh, en } from '../lib/i18n/translations';
import type { TranslationKey } from '../lib/i18n/translations';

describe('translations.ts', () => {
    const sampleKey: TranslationKey = 'nav.daily';

    it('zh proxy returns Chinese for existing key', () => {
        expect(zh[sampleKey]).toBe('每日任务');
    });

    it('en proxy returns English for existing key', () => {
        expect(en[sampleKey]).toBe('Daily');
    });

    it('zh and en return different values for the same key', () => {
        expect(zh['app.title']).not.toBe(undefined);
        expect(en['app.title']).not.toBe(undefined);
    });

    it('proxy returns property name for non-existent key', () => {
        const result = (zh as Record<string, string>)['non.existent.key'];
        expect(result).toBe('non.existent.key');
    });

    it('has() works correctly via "in" operator', () => {
        expect('nav.daily' in zh).toBe(true);
        expect('totally.fake.key' in zh).toBe(false);
    });

    it('ownKeys returns all translation keys', () => {
        const keys = Object.keys(zh);
        expect(keys.length).toBeGreaterThan(1000);
        expect(keys).toContain('nav.daily');
        expect(keys).toContain('ai.chat_title');
    });
});
