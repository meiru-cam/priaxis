// scripts/training/types.ts
//
// Types for the Training Data Pipeline. Supports DPO (Direct Preference
// Optimization) and SFT (Supervised Fine-Tuning) export formats, targeting
// small models like Qwen-3-4B/8B.

/** A preference pair: prompt + chosen response + rejected alternative */
export interface DPOPair {
  prompt: string;
  chosen: string;
  rejected: string;
}

/** An instruction-response pair with system prompt context */
export interface SFTExample {
  instruction: string;
  response: string;
  system: string;
}

/** A logged Wisdom Council conversation session */
export interface CouncilSession {
  timestamp: string;
  mentorId: string | null;
  messages: CouncilSessionMessage[];
}

export interface CouncilSessionMessage {
  role: 'user' | 'assistant';
  content: string;
}

/** A Claude Code conversation extracted from `.claude/projects/<hash>/*.jsonl`. */
export interface ConversationSession {
  sessionId: string;
  startTime: string;
  endTime: string;
  gitBranch: string | null;
  messages: ConversationMessage[];
  tags: SessionTag[];
}

export interface ConversationMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export type SessionTag = 'coach' | 'review' | 'plan' | 'priaxis-mcp' | 'code';

/** Summary of an export operation */
export interface ExportStats {
  format: 'dpo' | 'sft';
  totalExamples: number;
  outputPath: string;
}
