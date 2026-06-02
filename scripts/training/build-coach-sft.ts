// scripts/training/build-coach-sft.ts
//
// Builds a personalized-coach SFT dataset from Claude Code session JSONLs
// for the Priaxis project.
//
// Usage: npx tsx scripts/training/build-coach-sft.ts [--input <dir>] [--output <file>]
//
// Defaults:
//   input:  ~/.claude/projects/-Users-zhangmeiru-Downloads-earth-online-game/
//   output: training-data/coach-sft-v1.jsonl
//
// The output JSONL has one SFTExample per line:
//   { "instruction": "...", "response": "...", "system": "..." }

import { writeFileSync, mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { homedir } from 'os';
import { PROJECT_ROOT } from '../shared/paths.ts';
import type { SessionTag } from './types.ts';
import { loadSessions } from './extract-sessions.ts';
import { collectSessionSFT } from './collect-sessions.ts';

interface Args {
  input: string;
  output: string;
}

function parseArgs(argv: string[]): Args {
  const defaults: Args = {
    input: join(homedir(), '.claude/projects/-Users-zhangmeiru-Downloads-earth-online-game'),
    output: join(PROJECT_ROOT, 'training-data/coach-sft-v1.jsonl'),
  };
  const out = { ...defaults };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--input' && argv[i + 1]) { out.input = argv[++i]; }
    else if (a === '--output' && argv[i + 1]) { out.output = argv[++i]; }
  }
  return out;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  console.log(`[build-coach-sft] loading sessions from ${args.input}`);

  const sessions = loadSessions(args.input);
  console.log(`[build-coach-sft] parsed ${sessions.length} sessions`);

  const tagCounts: Record<SessionTag, number> = { coach: 0, review: 0, plan: 0, 'priaxis-mcp': 0, code: 0 };
  let totalMessages = 0;
  for (const s of sessions) {
    totalMessages += s.messages.length;
    for (const t of s.tags) tagCounts[t]++;
  }
  console.log(`[build-coach-sft] total messages: ${totalMessages}`);
  console.log(`[build-coach-sft] sessions by tag: ${JSON.stringify(tagCounts)}`);

  const examples = collectSessionSFT(sessions);
  console.log(`[build-coach-sft] extracted ${examples.length} SFT examples`);

  mkdirSync(dirname(args.output), { recursive: true });
  const body = examples.map((e) => JSON.stringify(e)).join('\n') + '\n';
  writeFileSync(args.output, body, 'utf8');
  console.log(`[build-coach-sft] wrote ${args.output}`);

  const totalBytes = body.length;
  console.log(`[build-coach-sft] dataset size: ${(totalBytes / 1024 / 1024).toFixed(2)} MB`);
}

main();
