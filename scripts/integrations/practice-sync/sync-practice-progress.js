#!/usr/bin/env node
/**
 * sync-practice-progress.mjs
 *
 * Reads the practice progress file from the LLMs-from-scratch project
 * and syncs it to Priaxis quests tagged with skill: markers.
 *
 * Quest context field convention:
 *   skill:leetcode          → fed by LeetCode Category Summary table
 *   skill:practice          → fed by Topic Readiness Summary table
 *   skill:study             → fed by Topic Readiness Summary (Studied column)
 *
 * The quest's definitionOfDone encodes the target, e.g.:
 *   "- [ ] 150 medium problems solved\n- [ ] 50 hard problems solved"
 *   "- [ ] 15 topics at interview-ready or above"
 *
 * Usage:
 *   node scripts/integrations/practice-sync/sync-practice-progress.js [--dry-run] [--verbose]
 *
 * Requires: bridge running on port 3002, web app open.
 */

import dotenv from 'dotenv';
import { readFile } from 'fs/promises';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(__dirname, '..', '..', '..', '.env') });

const BRIDGE_URL = `http://127.0.0.1:${process.env.BRIDGE_PORT || 3002}`;
const BRIDGE_TOKEN = process.env.BRIDGE_TOKEN || '';
const PROGRESS_FILE = resolve(
  process.env.HOME,
  '.claude/projects/-Users-zhangmeiru-O-Documents-Projects-LLMs-from-scratch/memory/project_practice_progress.md'
);

const DRY_RUN = process.argv.includes('--dry-run');
const VERBOSE = process.argv.includes('--verbose');

// ==================== Bridge helpers ====================

async function bridgeGet(path) {
  const res = await fetch(`${BRIDGE_URL}${path}`, {
    headers: { 'x-bridge-token': BRIDGE_TOKEN },
  });
  if (!res.ok) throw new Error(`GET ${path} failed: ${res.status}`);
  return res.json();
}

async function bridgePatch(path, body) {
  if (DRY_RUN) {
    console.log(`  [DRY RUN] PATCH ${path}`, JSON.stringify(body).slice(0, 120));
    return { status: 'dry-run' };
  }
  const res = await fetch(`${BRIDGE_URL}${path}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'x-bridge-token': BRIDGE_TOKEN },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`PATCH ${path} failed: ${res.status} ${await res.text()}`);
  return res.json();
}

async function bridgePost(path, body) {
  if (DRY_RUN) {
    console.log(`  [DRY RUN] POST ${path}`, JSON.stringify(body).slice(0, 120));
    return { status: 'dry-run', id: 'dry_run_id' };
  }
  const res = await fetch(`${BRIDGE_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-bridge-token': BRIDGE_TOKEN },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`POST ${path} failed: ${res.status} ${await res.text()}`);
  return res.json();
}

// ==================== Parse progress file ====================

function parseMarkdownTable(text, headerPattern) {
  const lines = text.split('\n');
  const headerIdx = lines.findIndex(l => l.includes(headerPattern));
  if (headerIdx === -1) return [];

  // Find the header row (has |)
  let tableStart = headerIdx;
  while (tableStart < lines.length && !lines[tableStart].includes('|')) tableStart++;
  if (tableStart >= lines.length) return [];

  const headers = lines[tableStart].split('|').map(h => h.trim()).filter(Boolean);
  // Skip separator row
  const dataStart = tableStart + 2;

  const rows = [];
  for (let i = dataStart; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line.startsWith('|')) break;
    const cells = line.split('|').map(c => c.trim()).filter(Boolean);
    if (cells.length === 0) break;
    const row = {};
    headers.forEach((h, idx) => { row[h.toLowerCase().replace(/\s+/g, '_')] = cells[idx] || '-'; });
    rows.push(row);
  }
  return rows;
}

function parseProgressFile(content) {
  return {
    leetcode: parseMarkdownTable(content, 'LeetCode Sessions'),
    leetcodeSummary: parseMarkdownTable(content, 'LeetCode Category Summary'),
    practice: parseMarkdownTable(content, 'Practice Sessions'),
    study: parseMarkdownTable(content, 'Study Sessions'),
    topicReadiness: parseMarkdownTable(content, 'Topic Readiness Summary'),
  };
}

// ==================== Compute metrics ====================

function computeLeetCodeMetrics(summary) {
  let totalSolved = 0;
  let totalAttempted = 0;
  const byCategory = {};

  for (const row of summary) {
    const solved = parseInt(row.solved) || 0;
    const attempted = parseInt(row.attempted) || 0;
    totalSolved += solved;
    totalAttempted += attempted;
    byCategory[row.category] = { solved, attempted };
  }

  return { totalSolved, totalAttempted, byCategory };
}

function computeLeetCodeDifficultyMetrics(sessions) {
  let mediumSolved = 0;
  let hardSolved = 0;

  for (const row of sessions) {
    const difficulty = (row.difficulty || '').toLowerCase();
    const passed = (row.optimal || row.passed || '').toLowerCase();
    if (passed === 'yes' || passed === '✓' || passed === 'true') {
      if (difficulty === 'medium') mediumSolved++;
      else if (difficulty === 'hard') hardSolved++;
    }
  }

  return { mediumSolved, hardSolved };
}

function computeTopicReadiness(topicReadiness) {
  const readinessLevels = ['Not started', 'Learning', 'Developing', 'Interview-ready', 'Mastered'];

  let interviewReady = 0;
  let studied = 0;
  let total = topicReadiness.length;

  for (const row of topicReadiness) {
    const readiness = row.readiness || 'Not started';
    const readinessIdx = readinessLevels.indexOf(readiness);
    if (readinessIdx >= 3) interviewReady++; // Interview-ready or Mastered
    if (row.studied && row.studied !== '-') studied++;
  }

  return { interviewReady, studied, total };
}

// ==================== Sync to Priaxis ====================

function extractSkillTag(quest) {
  const context = quest.context || '';
  const match = context.match(/skill:(\w+)/);
  return match ? match[1] : null;
}

function computeProgressPercent(current, target) {
  if (target <= 0) return 0;
  return Math.min(100, Math.round((current / target) * 100));
}

async function syncQuest(quest, metrics) {
  const tag = extractSkillTag(quest);
  if (!tag) return null;

  const dod = quest.definitionOfDone || '';
  let newProgress = null;
  let summary = '';

  if (tag === 'leetcode') {
    // Parse targets from DoD
    const mediumMatch = dod.match(/(\d+)\s*medium/i);
    const hardMatch = dod.match(/(\d+)\s*hard/i);
    const mediumTarget = mediumMatch ? parseInt(mediumMatch[1]) : 0;
    const hardTarget = hardMatch ? parseInt(hardMatch[1]) : 0;

    const { mediumSolved, hardSolved } = metrics.leetcodeDifficulty;
    const totalTarget = mediumTarget + hardTarget;
    const totalDone = Math.min(mediumSolved, mediumTarget) + Math.min(hardSolved, hardTarget);

    if (totalTarget > 0) {
      newProgress = computeProgressPercent(totalDone, totalTarget);
      summary = `${mediumSolved}/${mediumTarget} medium, ${hardSolved}/${hardTarget} hard`;
    }
  } else if (tag === 'practice') {
    // Target: N topics at interview-ready
    const targetMatch = dod.match(/(\d+)\s*topic/i);
    const target = targetMatch ? parseInt(targetMatch[1]) : metrics.topicReadiness.total;

    const { interviewReady } = metrics.topicReadiness;
    newProgress = computeProgressPercent(interviewReady, target);
    summary = `${interviewReady}/${target} topics interview-ready`;
  } else if (tag === 'study') {
    // Target: N topics studied
    const targetMatch = dod.match(/(\d+)\s*topic/i);
    const target = targetMatch ? parseInt(targetMatch[1]) : metrics.topicReadiness.total;

    const { studied } = metrics.topicReadiness;
    newProgress = computeProgressPercent(studied, target);
    summary = `${studied}/${target} topics studied`;
  }

  if (newProgress === null) return null;

  if (quest.progress === newProgress) {
    if (VERBOSE) console.log(`  "${quest.title}" — no change (${newProgress}%)`);
    return null;
  }

  console.log(`  "${quest.title}" — ${quest.progress}% → ${newProgress}% (${summary})`);

  await bridgePatch(`/api/game/quests/${quest.id}`, { progress: newProgress });
  return { questId: quest.id, oldProgress: quest.progress, newProgress, summary };
}

// ==================== Main ====================

async function main() {
  console.log('Reading progress file...');
  let content;
  try {
    content = await readFile(PROGRESS_FILE, 'utf-8');
  } catch (e) {
    console.error(`Cannot read progress file: ${PROGRESS_FILE}`);
    console.error(e.message);
    process.exit(1);
  }

  const data = parseProgressFile(content);
  if (VERBOSE) {
    console.log(`  LeetCode sessions: ${data.leetcode.length}`);
    console.log(`  LeetCode categories: ${data.leetcodeSummary.length}`);
    console.log(`  Practice sessions: ${data.practice.length}`);
    console.log(`  Study sessions: ${data.study.length}`);
    console.log(`  Topic readiness rows: ${data.topicReadiness.length}`);
  }

  const metrics = {
    leetcode: computeLeetCodeMetrics(data.leetcodeSummary),
    leetcodeDifficulty: computeLeetCodeDifficultyMetrics(data.leetcode),
    topicReadiness: computeTopicReadiness(data.topicReadiness),
  };

  console.log('\nMetrics:');
  console.log(`  LeetCode: ${metrics.leetcodeDifficulty.mediumSolved} medium, ${metrics.leetcodeDifficulty.hardSolved} hard solved`);
  console.log(`  Topics: ${metrics.topicReadiness.interviewReady}/${metrics.topicReadiness.total} interview-ready, ${metrics.topicReadiness.studied}/${metrics.topicReadiness.total} studied`);

  // Fetch all active quests
  console.log('\nFetching Priaxis quests...');
  let state;
  try {
    const raw = await bridgeGet('/api/game/state');
    state = raw.state || raw;
  } catch (e) {
    console.error('Cannot reach bridge. Is it running and web app open?');
    console.error(e.message);
    process.exit(1);
  }

  const quests = state.entities?.quests || [];
  const skillQuests = quests.filter(q => extractSkillTag(q));

  if (skillQuests.length === 0) {
    console.log('\nNo quests with skill: tags found. Create quests with "skill:leetcode", "skill:practice", or "skill:study" in their context field.');
    process.exit(0);
  }

  console.log(`\nFound ${skillQuests.length} skill-linked quests. Syncing...`);

  const updates = [];
  for (const quest of skillQuests) {
    const result = await syncQuest(quest, metrics);
    if (result) updates.push(result);
  }

  if (updates.length === 0) {
    console.log('\nNo progress changes detected.');
  } else {
    console.log(`\n${DRY_RUN ? '[DRY RUN] Would update' : 'Updated'} ${updates.length} quest(s).`);
  }
}

main().catch(e => {
  console.error('Sync failed:', e.message);
  process.exit(1);
});
