// ---------------------------------------------------------------------------
// Node
// ---------------------------------------------------------------------------

export type KGNodeType = 'value' | 'belief' | 'pattern' | 'skill' | 'goal';
export type KGNodeStatus = 'proposed' | 'confirmed' | 'rejected';
export type KGNodeSource = 'inferred' | 'user' | 'obsidian';

export interface KGNode {
  id: string;
  type: KGNodeType;
  label: string;
  description: string;
  confidence: number;           // 0-1
  status: KGNodeStatus;
  source: KGNodeSource;
  linkedEntities: string[];     // IDs of game entities (quests, seasons, tasks, habits)
  tags: string[];
  createdAt: string;            // ISO date
  updatedAt: string;            // ISO date
  sourceNoteId?: string;        // Obsidian vault path
  lastSyncedAt?: string;        // ISO timestamp of last sync
}

// ---------------------------------------------------------------------------
// Edge
// ---------------------------------------------------------------------------

export type KGEdgeType = 'supports' | 'contradicts' | 'requires' | 'derived-from' | 'related-to';

export interface KGEdge {
  id: string;
  source: string;               // node ID
  target: string;               // node ID
  type: KGEdgeType;
  weight: number;               // 0-1
  evidence: string;
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export interface KGState {
  nodes: KGNode[];
  edges: KGEdge[];
  lastSynthesis: string | null;       // ISO date of last weekly synthesis
  synthesisCadence: 'weekly';
}

export interface KGActions {
  // Node CRUD
  addNode: (node: KGNode) => void;
  updateNode: (id: string, updates: Partial<KGNode>) => void;
  removeNode: (id: string) => void;

  // Edge CRUD
  addEdge: (edge: KGEdge) => void;
  updateEdge: (id: string, updates: Partial<KGEdge>) => void;
  removeEdge: (id: string) => void;

  // Proposal review
  confirmNode: (id: string) => void;
  rejectNode: (id: string) => void;
  editAndConfirm: (id: string, edits: Partial<KGNode>) => void;

  // Bulk operations (used by weekly synthesis)
  bulkAddNodes: (nodes: KGNode[]) => void;
  bulkAddEdges: (edges: KGEdge[]) => void;

  // Synthesis tracking
  setLastSynthesis: (date: string) => void;

  // Bridge sync
  loadFromJSON: (state: Partial<KGState>) => void;
}

// ---------------------------------------------------------------------------
// Context management
// ---------------------------------------------------------------------------

export interface ContextConfig {
  maxNodes: number;             // total cap across all tiers (default: 30)
  maxTokens: number;            // token budget for KG context (default: 2000)
  timeWindow: number;           // days to look back for recency (default: 30)
  recencyWeight: number;        // 0-1, how much to favor recent nodes (default: 0.3)
  relevanceWeight: number;      // 0-1, how much to favor topical match (default: 0.7)
}

export const DEFAULT_CONTEXT_CONFIG: ContextConfig = {
  maxNodes: 30,
  maxTokens: 2000,
  timeWindow: 30,
  recencyWeight: 0.3,
  relevanceWeight: 0.7,
};
