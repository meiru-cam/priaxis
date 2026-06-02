import { useCallback } from 'react';
import { useUIStore } from '../../stores/ui-store';
import { zh, en } from './translations';
import type { TranslationKey } from './translations';

const translations = {
    zh,
    en,
};

export type { TranslationKey };

export function useTranslation() {
    const language = useUIStore((state) => state.language);

    const t = useCallback(
        (key: TranslationKey, params?: Record<string, string | number>): string => {
            let text = translations[language][key] || key;
            if (params) {
                Object.entries(params).forEach(([k, v]) => {
                    text = text.replace(`{${k}}`, String(v));
                });
            }
            return text;
        },
        [language],
    );

    return { t, language };
}
