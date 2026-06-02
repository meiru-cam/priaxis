import { describe, it, expect, beforeEach } from 'vitest';
import { useKGStore } from '../stores/kg-store';
import type { KGNode, KGEdge } from '../lib/kg/types';

function makeNode(overrides: Partial<KGNode> = {}): KGNode {
  const now = new Date().toISOString();
  return {
    id: `node_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    type: 'value',
    label: 'Test Node',
    description: 'A test node',
    confidence: 0.8,
    status: 'proposed',
    source: 'inferred',
    linkedEntities: [],
    tags: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeEdge(overrides: Partial<KGEdge> = {}): KGEdge {
  return {
    id: `edge_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    source: 'node-a',
    target: 'node-b',
    type: 'supports',
    weight: 0.7,
    evidence: 'test evidence',
    ...overrides,
  };
}

describe('kg-store', () => {
  beforeEach(() => {
    useKGStore.setState({
      nodes: [],
      edges: [],
      lastSynthesis: null,
      synthesisCadence: 'weekly',
    });
  });

  describe('addNode', () => {
    it('adds a node to the store', () => {
      const node = makeNode({ id: 'n1', label: 'Deep Work' });
      useKGStore.getState().addNode(node);
      expect(useKGStore.getState().nodes).toHaveLength(1);
      expect(useKGStore.getState().nodes[0].label).toBe('Deep Work');
    });
  });

  describe('updateNode', () => {
    it('updates fields on an existing node', () => {
      const node = makeNode({ id: 'n1', confidence: 0.5 });
      useKGStore.getState().addNode(node);
      useKGStore.getState().updateNode('n1', { confidence: 0.9 });
      expect(useKGStore.getState().nodes[0].confidence).toBe(0.9);
    });

    it('does nothing for a non-existent node', () => {
      useKGStore.getState().updateNode('missing', { confidence: 0.9 });
      expect(useKGStore.getState().nodes).toHaveLength(0);
    });
  });

  describe('removeNode', () => {
    it('removes a node and its connected edges', () => {
      const n1 = makeNode({ id: 'n1' });
      const n2 = makeNode({ id: 'n2' });
      const edge = makeEdge({ id: 'e1', source: 'n1', target: 'n2' });

      const store = useKGStore.getState();
      store.addNode(n1);
      store.addNode(n2);
      store.addEdge(edge);

      useKGStore.getState().removeNode('n1');
      expect(useKGStore.getState().nodes).toHaveLength(1);
      expect(useKGStore.getState().edges).toHaveLength(0);
    });
  });

  describe('addEdge', () => {
    it('adds an edge to the store', () => {
      const edge = makeEdge({ id: 'e1' });
      useKGStore.getState().addEdge(edge);
      expect(useKGStore.getState().edges).toHaveLength(1);
    });
  });

  describe('updateEdge', () => {
    it('updates fields on an existing edge', () => {
      const edge = makeEdge({ id: 'e1', weight: 0.3 });
      useKGStore.getState().addEdge(edge);
      useKGStore.getState().updateEdge('e1', { weight: 0.9 });
      expect(useKGStore.getState().edges[0].weight).toBe(0.9);
    });
  });

  describe('removeEdge', () => {
    it('removes an edge by id', () => {
      const edge = makeEdge({ id: 'e1' });
      useKGStore.getState().addEdge(edge);
      useKGStore.getState().removeEdge('e1');
      expect(useKGStore.getState().edges).toHaveLength(0);
    });
  });

  describe('confirmNode', () => {
    it('transitions a proposed node to confirmed', () => {
      const node = makeNode({ id: 'n1', status: 'proposed' });
      useKGStore.getState().addNode(node);
      useKGStore.getState().confirmNode('n1');
      const updated = useKGStore.getState().nodes[0];
      expect(updated.status).toBe('confirmed');
    });
  });

  describe('rejectNode', () => {
    it('transitions a proposed node to rejected', () => {
      const node = makeNode({ id: 'n1', status: 'proposed' });
      useKGStore.getState().addNode(node);
      useKGStore.getState().rejectNode('n1');
      const updated = useKGStore.getState().nodes[0];
      expect(updated.status).toBe('rejected');
    });
  });

  describe('editAndConfirm', () => {
    it('applies edits and sets status to confirmed', () => {
      const node = makeNode({ id: 'n1', status: 'proposed', label: 'Old' });
      useKGStore.getState().addNode(node);
      useKGStore.getState().editAndConfirm('n1', { label: 'New' });
      const updated = useKGStore.getState().nodes[0];
      expect(updated.status).toBe('confirmed');
      expect(updated.label).toBe('New');
    });
  });

  describe('bulkAddNodes', () => {
    it('adds multiple nodes at once', () => {
      const nodes = [makeNode({ id: 'n1' }), makeNode({ id: 'n2' }), makeNode({ id: 'n3' })];
      useKGStore.getState().bulkAddNodes(nodes);
      expect(useKGStore.getState().nodes).toHaveLength(3);
    });
  });

  describe('bulkAddEdges', () => {
    it('adds multiple edges at once', () => {
      const edges = [makeEdge({ id: 'e1' }), makeEdge({ id: 'e2' })];
      useKGStore.getState().bulkAddEdges(edges);
      expect(useKGStore.getState().edges).toHaveLength(2);
    });
  });

  describe('setLastSynthesis', () => {
    it('records the synthesis date', () => {
      useKGStore.getState().setLastSynthesis('2026-04-06T20:00:00Z');
      expect(useKGStore.getState().lastSynthesis).toBe('2026-04-06T20:00:00Z');
    });
  });

  describe('loadFromJSON', () => {
    it('replaces state fields from a JSON payload', () => {
      const node = makeNode({ id: 'n1', label: 'Loaded' });
      useKGStore.getState().loadFromJSON({ nodes: [node] });
      expect(useKGStore.getState().nodes).toHaveLength(1);
      expect(useKGStore.getState().nodes[0].label).toBe('Loaded');
    });

    it('preserves fields not present in the payload', () => {
      useKGStore.getState().setLastSynthesis('2026-04-01');
      useKGStore.getState().loadFromJSON({ nodes: [] });
      expect(useKGStore.getState().lastSynthesis).toBe('2026-04-01');
    });
  });
});
