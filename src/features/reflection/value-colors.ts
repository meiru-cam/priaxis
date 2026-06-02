/**
 * Shared color palette for value tags (career/curiosity/connect/finance/adventure).
 *
 * Single source of truth used by:
 * - QuarterPane.tsx (season cards — hex)
 * - ValueAllocationChart.tsx (bar fills — hex)
 * - ValueArcHeatmap.tsx (cells — rgba composed from RGB triples)
 *
 * Keep these in sync if you add a new ValueTag. The shape is enforced by
 * `Record<ValueTag, …>` so missing entries are TypeScript errors.
 */
import type { ValueTag } from '../../types/reflection';

export const VALUE_COLORS_HEX: Record<ValueTag, string> = {
    career: '#ea580c',
    curiosity: '#7c3aed',
    connect: '#db2777',
    finance: '#2563eb',
    adventure: '#859900',
};

export const VALUE_COLORS_RGB: Record<ValueTag, string> = {
    career: '234,88,12',
    curiosity: '124,58,237',
    connect: '219,39,119',
    finance: '37,99,235',
    adventure: '133,153,0',
};
