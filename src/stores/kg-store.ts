// src/stores/kg-store.ts
//
// Knowledge Graph store — manages nodes (values, beliefs, patterns, goals),
// edges, and synthesis metadata. Surfaced on /kg and consumed by the weekly
// synthesis for pattern detection.

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { createStorageAdapter } from '../lib/storage';
import type { KGState, KGActions, KGNode, KGEdge } from '../lib/kg/types';

const initialState: KGState = {
  nodes: [],
  edges: [],
  lastSynthesis: null,
  synthesisCadence: 'weekly',
};

export const useKGStore = create<KGState & KGActions>()(
  persist(
    (set) => ({
      ...initialState,

      addNode: (node: KGNode) => {
        set((state) => {
          if (state.nodes.some((n) => n.id === node.id)) return state;
          return { nodes: [...state.nodes, node] };
        });
      },

      updateNode: (id: string, updates: Partial<KGNode>) => {
        set((state) => ({
          nodes: state.nodes.map((n) =>
            n.id === id ? { ...n, ...updates, updatedAt: new Date().toISOString() } : n,
          ),
        }));
      },

      removeNode: (id: string) => {
        set((state) => ({
          nodes: state.nodes.filter((n) => n.id !== id),
          edges: state.edges.filter((e) => e.source !== id && e.target !== id),
        }));
      },

      addEdge: (edge: KGEdge) => {
        set((state) => {
          if (state.edges.some((e) => e.id === edge.id)) return state;
          return { edges: [...state.edges, edge] };
        });
      },

      updateEdge: (id: string, updates: Partial<KGEdge>) => {
        set((state) => ({
          edges: state.edges.map((e) =>
            e.id === id ? { ...e, ...updates } : e,
          ),
        }));
      },

      removeEdge: (id: string) => {
        set((state) => ({ edges: state.edges.filter((e) => e.id !== id) }));
      },

      confirmNode: (id: string) => {
        set((state) => ({
          nodes: state.nodes.map((n) =>
            n.id === id
              ? { ...n, status: 'confirmed' as const, updatedAt: new Date().toISOString() }
              : n,
          ),
        }));
      },

      rejectNode: (id: string) => {
        set((state) => ({
          nodes: state.nodes.map((n) =>
            n.id === id
              ? { ...n, status: 'rejected' as const, updatedAt: new Date().toISOString() }
              : n,
          ),
        }));
      },

      editAndConfirm: (id: string, edits: Partial<KGNode>) => {
        set((state) => ({
          nodes: state.nodes.map((n) =>
            n.id === id
              ? { ...n, ...edits, status: 'confirmed' as const, updatedAt: new Date().toISOString() }
              : n,
          ),
        }));
      },

      bulkAddNodes: (nodes: KGNode[]) => {
        set((state) => {
          const existingIds = new Set(state.nodes.map((n) => n.id));
          const newNodes = nodes.filter((n) => !existingIds.has(n.id));
          if (newNodes.length === 0) return state;
          return { nodes: [...state.nodes, ...newNodes] };
        });
      },

      bulkAddEdges: (edges: KGEdge[]) => {
        set((state) => {
          const existingIds = new Set(state.edges.map((e) => e.id));
          const newEdges = edges.filter((e) => !existingIds.has(e.id));
          if (newEdges.length === 0) return state;
          return { edges: [...state.edges, ...newEdges] };
        });
      },

      setLastSynthesis: (date: string) => {
        set({ lastSynthesis: date });
      },

      loadFromJSON: (state: Partial<KGState>) => {
        set((prev) => ({
          ...prev,
          ...(state.nodes !== undefined && { nodes: state.nodes }),
          ...(state.edges !== undefined && { edges: state.edges }),
          ...(state.lastSynthesis !== undefined && { lastSynthesis: state.lastSynthesis }),
          ...(state.synthesisCadence !== undefined && { synthesisCadence: state.synthesisCadence }),
        }));
      },
    }),
    {
      name: 'priaxis:kg',
      storage: createJSONStorage(() => createStorageAdapter()),
      partialize: (state) => ({
        nodes: state.nodes,
        edges: state.edges,
        lastSynthesis: state.lastSynthesis,
        synthesisCadence: state.synthesisCadence,
      }),
    },
  ),
);
