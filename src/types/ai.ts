export type Role = 'user' | 'model' | 'tool';
export type AssistantStyle = 'nudge' | 'strategy';

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

export interface AIIntentTarget {
    entityType?: 'season' | 'chapter' | 'quest' | 'task';
    entityId?: string;
    seasonId?: string;
    chapterId?: string;
}

export interface AIIntent {
    source: 'user' | 'monitor' | 'review' | 'recommendation' | 'intervention';
    mode: 'chat' | 'edit';
    style?: AssistantStyle;
    goal?:
        | 'diagnose'
        | 'repair_design'
        | 'generate_breakdown'
        | 'review'
        | 'discuss_tradeoff'
        | 'focus_recovery';
    target?: AIIntentTarget;
    recommendationId?: string;
    initialPrompt?: string;
    autoRun?: boolean;
}

export interface ToolCall {
    id: string;
    name: string;
    args: Record<string, JsonValue>;
}

export interface ToolOutput {
    id: string; // Must match ToolCall id
    name: string;
    output: Record<string, JsonValue>;
    isError?: boolean;
}

export interface ToolExecuted {
    name: string;
    result: JsonValue | Record<string, unknown>;
}

export interface PendingMutation {
    id: string;
    toolName: string;
    args: Record<string, JsonValue>;
    status: 'pending' | 'completed' | 'cancelled' | 'failed' | 'replaced';
}

export interface ChatMessage {
    id: string;
    role: Role;
    content: string;
    timestamp: number;
    toolCalls?: ToolCall[];
    toolOutputs?: ToolOutput[];
    toolsExecuted?: ToolExecuted[];
    pendingMutation?: PendingMutation;
}

export interface GlobalAIState {
    isOpen: boolean;
    setIsOpen: (isOpen: boolean) => void;
}
