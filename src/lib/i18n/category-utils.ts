import type { Category } from '../../types/task';
import type { TranslationKey } from './translations';

const BUILT_IN_CATEGORY_KEYS: Record<string, TranslationKey> = {
  career: 'season.value.career',
  curiosity: 'season.value.curiosity',
  connect: 'season.value.connect',
  finance: 'season.value.finance',
  adventure: 'season.value.adventure',
};

/**
 * Resolve a localized category name.
 * Priority: built-in translation → nameEn/name by language → fallbackName → raw ID.
 */
export function getLocalizedCategoryName(
  categoryId: string,
  language: 'zh' | 'en',
  categories: Category[],
  t: (key: TranslationKey) => string,
  fallbackName?: string,
): string {
  const builtInKey = BUILT_IN_CATEGORY_KEYS[categoryId];
  if (builtInKey) return t(builtInKey);

  const cat = categories.find((c) => c.id === categoryId);
  if (cat) {
    const preferred = language === 'en'
      ? (cat.nameEn?.trim() || cat.name?.trim())
      : cat.name?.trim();
    if (preferred) return preferred;
  }

  return fallbackName || categoryId;
}
