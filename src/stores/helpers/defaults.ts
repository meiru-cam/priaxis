import type { GameData } from '../../types/game-data';

export const STORAGE_KEY = 'priaxis:game';

export const DEFAULT_BELIEF_SYSTEM: GameData['beliefSystem'] = {
    mode: 'default',
    profileBeliefs: [],
};

export const DEFAULT_PERSONAL_SKILLS: GameData['personalSkills'] = {
    registry: [],
    legacyArchived: false,
};

export const DEFAULT_LORE_PROFILE: GameData['loreProfile'] = {
    worldTheme: 'Reality Adventure',
    playerArchetype: 'Builder',
    taboos: [],
    preferredTone: 'grounded',
    freeTextLore: '',
    version: 1,
};

export function clampNumber(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
}

export function parseSkillPath(path: string): { category: 'magician' | 'systemBalancer' | 'observer'; skill: string } | null {
    const [category, skill] = path.split('.');
    if (!category || !skill) return null;
    if (!['magician', 'systemBalancer', 'observer'].includes(category)) return null;
    return {
        category: category as 'magician' | 'systemBalancer' | 'observer',
        skill,
    };
}
