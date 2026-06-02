/**
 * Belief Slice (formerly experience-slice).
 *
 * The RPG write paths (XP, skills, stats, player progression) were retired in
 * v23a — `experience`/`level`/`stats`/`skills` no longer exist on GameData.
 * Only the belief-system mutators remain; v23b folds these into `profile`.
 */
import { produce } from 'immer';
import type { BeliefSystemMode } from '../../types/game-data';
import type { GameStore, SliceCreator } from '../game-store-types';

export const createExperienceSlice: SliceCreator = (set) => ({
    setBeliefMode: (mode: BeliefSystemMode) => {
        set(
            produce((state: GameStore) => {
                state.profile.beliefs.mode = mode;
            })
        );
    },

    setProfileBeliefs: (beliefs: string[]) => {
        const normalizedBeliefs = beliefs
            .map((item) => item.trim())
            .filter((item, idx, arr) => item.length > 0 && arr.indexOf(item) === idx)
            .slice(0, 20);
        set(
            produce((state: GameStore) => {
                state.profile.beliefs.profileBeliefs = normalizedBeliefs;
            })
        );
    },
});
