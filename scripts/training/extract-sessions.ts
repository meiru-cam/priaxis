// scripts/training/extract-sessions.ts
//
// Parses Claude Code JSONL session files (.claude/projects/<hash>/*.jsonl)
// into ConversationSession objects suitable for SFT extraction.

import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import type { ConversationSession, ConversationMessage, SessionTag } from './types.ts';

interface ClaudeCodeRecord {
  type: string;
  isSidechain?: boolean;
  timestamp?: string;
  sessionId?: string;
  gitBranch?: string | null;
  message?: {
    role?: string;
    content?: string | Array<{ type: string; text?: string; name?: string }>;
  };
}

const COMMAND_WRAPPER_RE = /<(command-name|command-message|command-args|local-command-stdout|local-command-stderr)>[\s\S]*?<\/\1>\s*/g;
const SYSTEM_REMINDER_RE = /<system-reminder>[\s\S]*?<\/system-reminder>\s*/g;
const USER_PROMPT_HOOK_RE = /<user-prompt-submit-hook>[\s\S]*?<\/user-prompt-submit-hook>\s*/g;

function cleanUserText(raw: string): string {
  return raw
    .replace(COMMAND_WRAPPER_RE, '')
    .replace(SYSTEM_REMINDER_RE, '')
    .replace(USER_PROMPT_HOOK_RE, '')
    .trim();
}

function extractAssistantText(content: unknown): string {
  if (typeof content === 'string') return content.trim();
  if (!Array.isArray(content)) return '';
  const parts: string[] = [];
  for (const block of content) {
    if (block && typeof block === 'object' && block.type === 'text' && typeof block.text === 'string') {
      parts.push(block.text);
    }
  }
  return parts.join('\n\n').trim();
}

function extractToolUses(content: unknown): string[] {
  if (!Array.isArray(content)) return [];
  const names: string[] = [];
  for (const block of content) {
    if (block && typeof block === 'object' && block.type === 'tool_use' && typeof block.name === 'string') {
      names.push(block.name);
    }
  }
  return names;
}

function classifySession(messages: ConversationMessage[], toolNames: Set<string>): SessionTag[] {
  const tags = new Set<SessionTag>();
  const firstUserText = messages.find((m) => m.role === 'user')?.content ?? '';
  const allUserText = messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n');

  if (/\/coach\b/.test(allUserText)) tags.add('coach');
  if (/\/review\b/.test(allUserText)) tags.add('review');
  if (/\/plan\b/.test(allUserText)) tags.add('plan');

  for (const name of toolNames) {
    if (name.startsWith('mcp__priaxis__')) {
      tags.add('priaxis-mcp');
      break;
    }
  }

  if (tags.size === 0) tags.add('code');
  void firstUserText;
  return Array.from(tags);
}

export function parseSessionFile(filePath: string): ConversationSession | null {
  let raw: string;
  try {
    raw = readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }

  const messages: ConversationMessage[] = [];
  const toolNames = new Set<string>();
  let sessionId = '';
  let gitBranch: string | null = null;
  let startTime = '';
  let endTime = '';

  for (const line of raw.split('\n')) {
    if (!line.trim()) continue;
    let r: ClaudeCodeRecord;
    try {
      r = JSON.parse(line) as ClaudeCodeRecord;
    } catch {
      continue;
    }
    if (r.isSidechain) continue;
    if (r.sessionId && !sessionId) sessionId = r.sessionId;
    if (r.gitBranch !== undefined && gitBranch === null) gitBranch = r.gitBranch;

    if (r.type === 'user' && r.message?.role === 'user') {
      const content = r.message.content;
      if (typeof content !== 'string') continue;
      const cleaned = cleanUserText(content);
      if (!cleaned) continue;
      const ts = r.timestamp ?? '';
      if (!startTime) startTime = ts;
      if (ts) endTime = ts;
      messages.push({ role: 'user', content: cleaned, timestamp: ts });
    } else if (r.type === 'assistant' && r.message?.role === 'assistant') {
      const content = r.message.content;
      const text = extractAssistantText(content);
      for (const name of extractToolUses(content)) toolNames.add(name);
      if (!text) continue;
      const ts = r.timestamp ?? '';
      if (!startTime) startTime = ts;
      if (ts) endTime = ts;
      messages.push({ role: 'assistant', content: text, timestamp: ts });
    }
  }

  if (messages.length < 2 || !sessionId) return null;

  return {
    sessionId,
    startTime,
    endTime,
    gitBranch,
    messages,
    tags: classifySession(messages, toolNames),
  };
}

export function loadSessions(dir: string): ConversationSession[] {
  let files: string[];
  try {
    files = readdirSync(dir).filter((f) => f.endsWith('.jsonl'));
  } catch {
    return [];
  }
  const sessions: ConversationSession[] = [];
  for (const f of files) {
    const parsed = parseSessionFile(join(dir, f));
    if (parsed) sessions.push(parsed);
  }
  return sessions;
}
