// scripts/training/collect-sessions.ts
//
// Converts ConversationSession[] into SFTExample[] — one example per
// clean user→assistant turn. Mirrors the collectCouncilSFT pattern.

import type { ConversationSession, SFTExample } from './types.ts';

const ERROR_PATTERNS = [
  'Bridge error',
  'Unauthorized',
  'ECONNREFUSED',
  'InputValidationError',
];

const MIN_USER_CHARS = 10;
const MIN_ASSISTANT_CHARS = 20;

function buildSystemPrompt(session: ConversationSession): string {
  const tagList = session.tags.join(', ');
  return `Priaxis Claude Code session · tags: ${tagList} · git: ${session.gitBranch ?? 'unknown'}`;
}

function hasErrorSignature(text: string): boolean {
  return ERROR_PATTERNS.some((p) => text.includes(p));
}

export function collectSessionSFT(sessions: ConversationSession[], minTurns = 3): SFTExample[] {
  const examples: SFTExample[] = [];

  for (const session of sessions) {
    if (session.messages.length < minTurns) continue;

    const system = buildSystemPrompt(session);

    for (let i = 0; i < session.messages.length - 1; i++) {
      const user = session.messages[i];
      const assistant = session.messages[i + 1];
      if (user.role !== 'user' || assistant.role !== 'assistant') continue;
      if (user.content.length < MIN_USER_CHARS) continue;
      if (assistant.content.length < MIN_ASSISTANT_CHARS) continue;
      if (hasErrorSignature(assistant.content)) continue;

      examples.push({
        instruction: user.content,
        response: assistant.content,
        system,
      });
    }
  }

  return examples;
}
