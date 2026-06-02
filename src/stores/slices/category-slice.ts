/**
 * Category Slice - Category CRUD
 */

import type { Category } from '../../types/task';
import type { SliceCreator } from '../game-store-types';
import { createPrefixedId } from '../../lib/id';

const generateId = (prefix: string) => createPrefixedId(prefix, 9);

export const createCategorySlice: SliceCreator = (set) => ({
    addCategory: (category: Omit<Category, 'id'>) => {
        const newCategory: Category = { ...category, id: generateId('cat') };
        set((state) => ({
            entities: { ...state.entities, categories: [...state.entities.categories, newCategory] },
        }));
    },

    updateCategory: (id: string, updates: Partial<Category>) => {
        set((state) => ({
            entities: {
                ...state.entities,
                categories: state.entities.categories.map((c) =>
                    c.id === id ? { ...c, ...updates } : c
                ),
            },
        }));
    },

    deleteCategory: (id: string) => {
        set((state) => ({
            entities: { ...state.entities, categories: state.entities.categories.filter((c) => c.id !== id) },
        }));
    },
});
