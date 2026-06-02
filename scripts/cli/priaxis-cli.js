#!/usr/bin/env node

/**
 * Priaxis CLI — Agent-friendly interface for reading/editing game data.
 *
 * Usage:
 *   node scripts/cli/priaxis-cli.js overview
 *   node scripts/cli/priaxis-cli.js season list
 *   node scripts/cli/priaxis-cli.js season show <id>
 *   node scripts/cli/priaxis-cli.js season create --name "..." --values "career,connect" [--description "..."]
 *   node scripts/cli/priaxis-cli.js season update <id> --status completed
 *   node scripts/cli/priaxis-cli.js quest list [--season-id <id>] [--status active]
 *   node scripts/cli/priaxis-cli.js quest show <id>
 *   node scripts/cli/priaxis-cli.js quest create --title "..." [--season-id <id>] [--important]
 *   node scripts/cli/priaxis-cli.js quest update <id> --deadline 2026-05-15
 *   node scripts/cli/priaxis-cli.js task list [--quest-id <id>] [--status todo|in_progress|completed]
 *   node scripts/cli/priaxis-cli.js task show <id>
 *   node scripts/cli/priaxis-cli.js task create --name "..." [--quest-id <id>] [--important]
 *   node scripts/cli/priaxis-cli.js task complete <id>
 *   node scripts/cli/priaxis-cli.js task start <id>
 *   node scripts/cli/priaxis-cli.js task delete <id>
 *   node scripts/cli/priaxis-cli.js task update <id> --status in_progress --name "new name"
 *   node scripts/cli/priaxis-cli.js habit list [--status active]
 *   node scripts/cli/priaxis-cli.js habit show <id>
 *   node scripts/cli/priaxis-cli.js habit create --name "..." [--frequency-type daily]
 *   node scripts/cli/priaxis-cli.js habit update <id> --active false
 *   node scripts/cli/priaxis-cli.js habit checkin <id>
 *   node scripts/cli/priaxis-cli.js reward list [--status available]
 *   node scripts/cli/priaxis-cli.js reward redeem <id>
 *   node scripts/cli/priaxis-cli.js review list [--type weekly]
 *   node scripts/cli/priaxis-cli.js journal weekly [--week-start 2024-01-01]
 *   node scripts/cli/priaxis-cli.js journal daily [--date 2024-01-01]
 *   node scripts/cli/priaxis-cli.js event list [--type xp_gain] [--limit 20]
 *
 * Common flags for create/update (season, quest, task):
 *   --motivation "..."  Free-text "why this matters"
 *   --reward "drink 1 coffee"  Parseable reward text fed to the Reward Board
 *
 * Environment:
 *   BRIDGE_URL   — Bridge base URL (default: http://127.0.0.1:3002)
 *   BRIDGE_TOKEN — Auth token (default: reads from .env or uses dev fallback)
 */

import { readFileSync } from 'fs';
import { resolve, dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { spawn } from 'child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

function loadBridgeToken() {
  if (process.env.BRIDGE_TOKEN) return process.env.BRIDGE_TOKEN;

  // Try .env file
  try {
    const envPath = resolve(__dirname, '..', '..', '.env');
    const envContent = readFileSync(envPath, 'utf-8');
    const match = envContent.match(/^BRIDGE_TOKEN=(.+)$/m);
    if (match) return match[1].trim();
  } catch {
    // ignore
  }

  return '';
}

const BRIDGE_URL = process.env.BRIDGE_URL || 'http://127.0.0.1:3002';
const BRIDGE_TOKEN = loadBridgeToken();

// ---------------------------------------------------------------------------
// HTTP helpers
// ---------------------------------------------------------------------------

async function api(method, path, body) {
  const url = `${BRIDGE_URL}${path}`;
  const headers = { 'Content-Type': 'application/json' };
  if (BRIDGE_TOKEN) headers['x-bridge-token'] = BRIDGE_TOKEN;

  const options = { method, headers };
  if (body !== undefined) options.body = JSON.stringify(body);

  const res = await fetch(url, options);
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }

  if (!res.ok) {
    const msg = data?.error || data?.raw || res.statusText;
    throw new Error(`API ${method} ${path} → ${res.status}: ${msg}`);
  }
  return data;
}

// ---------------------------------------------------------------------------
// Arg parsing
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  let i = 0;
  while (i < argv.length) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        flags[key] = next;
        i += 2;
      } else {
        flags[key] = true;
        i += 1;
      }
    } else {
      positional.push(arg);
      i += 1;
    }
  }
  return { positional, flags };
}

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

function out(data) {
  console.log(JSON.stringify(data, null, 2));
}

function kebabToCamel(str) {
  return str.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
}

function buildQs(obj) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== null) params.set(k, v);
  }
  const s = params.toString();
  return s ? '?' + s : '';
}

function parseFlagValue(val) {
  if (val === 'true') return true;
  if (val === 'false') return false;
  return val;
}

function die(msg) {
  console.error(`Error: ${msg}`);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

async function cmdOverview() {
  const data = await api('GET', '/api/game/overview');
  out(data);
}

// --- Season ---

async function cmdSeasonList(flags) {
  out(await api('GET', `/api/game/seasons${buildQs({ status: flags.status })}`));
}

async function cmdSeasonShow(id) {
  if (!id) die('Usage: season show <id>');
  const data = await api('GET', `/api/game/seasons/${encodeURIComponent(id)}`);
  out(data);
}

async function cmdSeasonCreate(flags) {
  if (!flags.name) die('--name is required');
  // Parse --values "career,connect" into array. Fall back to single --category for compat.
  let values;
  if (flags.values) {
    values = String(flags.values).split(',').map((v) => v.trim()).filter(Boolean);
  } else if (flags.category) {
    values = [flags.category];
  }
  const body = {
    name: flags.name,
    category: flags.category || (values && values[0]) || 'career',
    values,
    description: flags.description || '',
    startDate: flags['start-date'] || new Date().toISOString().slice(0, 10),
    endDate: flags['end-date'] || undefined,
    status: flags.status || 'active',
    important: flags.important === 'true' || flags.important === true || false,
    motivation: flags.motivation || undefined,
    reward: flags.reward || undefined,
  };
  const data = await api('POST', '/api/game/seasons', body);
  out(data);
}

async function cmdSeasonUpdate(id, flags) {
  if (!id) die('Usage: season update <id> --field value');
  const body = {};
  for (const key of ['name', 'description', 'status', 'category', 'important', 'start-date', 'end-date', 'context', 'motivation', 'reward', 'attainable']) {
    if (flags[key] !== undefined) {
      body[kebabToCamel(key)] = flags[key];
    }
  }
  // --values "career,connect" → array
  if (flags.values !== undefined) {
    body.values = String(flags.values).split(',').map((v) => v.trim()).filter(Boolean);
  }
  if (Object.keys(body).length === 0) die('No update fields provided');
  const data = await api('PATCH', `/api/game/seasons/${encodeURIComponent(id)}`, body);
  out(data);
}

// --- Quest ---

async function cmdQuestList(flags) {
  out(await api('GET', `/api/game/quests${buildQs({ seasonId: flags['season-id'], status: flags.status })}`));
}

async function cmdQuestShow(id) {
  if (!id) die('Usage: quest show <id>');
  const data = await api('GET', `/api/game/quests/${encodeURIComponent(id)}`);
  out(data);
}

async function cmdQuestCreate(flags) {
  if (!flags.title) die('--title is required');
  const body = {
    title: flags.title,
    status: flags.status || 'active',
    important: flags.important === 'true' || flags.important === true || false,
    seasonId: flags['season-id'] || undefined,
    deadline: flags.deadline || undefined,
    unlockTime: flags['unlock-time'] || flags['start-date'] || undefined,
    definitionOfDone: flags['definition-of-done'] || flags.dod || undefined,
    context: flags.context || undefined,
    reward: flags.reward || undefined,
  };
  const data = await api('POST', '/api/game/quests', body);
  out(data);
}

async function cmdQuestUpdate(id, flags) {
  if (!id) die('Usage: quest update <id> --field value');
  const body = {};
  // Progress is derived from linked tasks (recalculateQuestProgress) — not settable.
  for (const key of ['title', 'status', 'important', 'deadline', 'unlock-time', 'definition-of-done', 'context', 'reward']) {
    if (flags[key] !== undefined) {
      body[kebabToCamel(key)] = flags[key];
    }
  }
  if (Object.keys(body).length === 0) die('No update fields provided');
  const data = await api('PATCH', `/api/game/quests/${encodeURIComponent(id)}`, body);
  out(data);
}

// --- Task ---

async function cmdTaskList(flags) {
  out(await api('GET', `/api/game/tasks${buildQs({ questId: flags['quest-id'], seasonId: flags['season-id'], status: flags.status })}`));
}

async function cmdTaskShow(id) {
  if (!id) die('Usage: task show <id>');
  const data = await api('GET', `/api/game/tasks/${encodeURIComponent(id)}`);
  out(data);
}

async function cmdTaskCreate(flags) {
  if (!flags.name) die('--name is required');
  const body = {
    name: flags.name,
    important: flags.important === 'true' || flags.important === true || false,
    effort: flags.effort || 'medium',
    taskType: flags['task-type'] || flags.type || 'tax',
    linkedMainQuestId: flags['quest-id'] || undefined,
    linkedSeasonId: flags['season-id'] || undefined,
    deadline: flags.deadline || undefined,
  };
  const data = await api('POST', '/api/game/tasks', body);
  out(data);
}

async function cmdTaskUpdate(id, flags) {
  if (!id) die('Usage: task update <id> --field value');
  const body = {};
  for (const key of ['name', 'status', 'important', 'effort', 'task-type', 'deadline', 'pinned']) {
    if (flags[key] !== undefined) {
      body[kebabToCamel(key)] = parseFlagValue(flags[key]);
    }
  }
  if (Object.keys(body).length === 0) die('No update fields provided');
  const data = await api('PATCH', `/api/game/tasks/${encodeURIComponent(id)}`, body);
  out(data);
}

async function cmdTaskComplete(id) {
  if (!id) die('Usage: task complete <id>');
  const data = await api('POST', `/api/game/tasks/${encodeURIComponent(id)}/complete`);
  out(data);
}

async function cmdTaskStart(id) {
  if (!id) die('Usage: task start <id>');
  const data = await api('POST', `/api/game/tasks/${encodeURIComponent(id)}/start`);
  out(data);
}

async function cmdTaskDelete(id) {
  if (!id) die('Usage: task delete <id>');
  const data = await api('DELETE', `/api/game/tasks/${encodeURIComponent(id)}`);
  out(data);
}

// --- Habit ---

async function cmdHabitList(flags) {
  out(await api('GET', `/api/game/habits${buildQs({ status: flags.status })}`));
}

async function cmdHabitShow(id) {
  if (!id) die('Usage: habit show <id>');
  const data = await api('GET', `/api/game/habits/${encodeURIComponent(id)}`);
  out(data);
}

async function cmdHabitCreate(flags) {
  if (!flags.name) die('--name is required');
  const body = {
    name: flags.name,
    frequencyType: flags['frequency-type'] || undefined,
    targetPerDay: flags['target-per-day'] ? Number(flags['target-per-day']) : undefined,
    targetDaysPerWeek: flags['target-days-per-week'] ? Number(flags['target-days-per-week']) : undefined,
    daysOfWeek: flags['days-of-week']
      ? String(flags['days-of-week']).split(',').map((d) => Number(d.trim())).filter((n) => !Number.isNaN(n))
      : undefined,
    effort: flags.effort || undefined,
    emoji: flags.emoji || undefined,
    seasonId: flags['season-id'] || undefined,
    description: flags.description || undefined,
    startDate: flags['start-date'] || undefined,
    endDate: flags['end-date'] || undefined,
    challengeStartDate: flags['challenge-start-date'] || undefined,
    challengeTarget: flags['challenge-target'] ? Number(flags['challenge-target']) : undefined,
    challengeWindow: flags['challenge-window'] ? Number(flags['challenge-window']) : undefined,
  };
  const data = await api('POST', '/api/game/habits', body);
  out(data);
}

async function cmdHabitUpdate(id, flags) {
  if (!id) die('Usage: habit update <id> --field value');
  const body = {};
  for (const key of ['name', 'description', 'emoji', 'frequency-type', 'target-per-day', 'target-days-per-week', 'effort', 'start-date', 'end-date', 'active', 'season-id', 'reminder-time', 'challenge-start-date', 'challenge-round', 'challenge-target', 'challenge-window', 'challenge-carry-over', 'equipped']) {
    if (flags[key] !== undefined) {
      const camel = kebabToCamel(key);
      const val = flags[key];
      if (key === 'target-per-day' || key === 'target-days-per-week' || key === 'challenge-target' || key === 'challenge-window' || key === 'challenge-round') {
        body[camel] = Number(val);
      } else {
        body[camel] = parseFlagValue(val);
      }
    }
  }
  // --days-of-week "1,3,5" → number[]
  if (flags['days-of-week'] !== undefined) {
    body.daysOfWeek = String(flags['days-of-week']).split(',').map((d) => Number(d.trim())).filter((n) => !Number.isNaN(n));
  }
  if (Object.keys(body).length === 0) die('No update fields provided');
  const data = await api('PATCH', `/api/game/habits/${encodeURIComponent(id)}`, body);
  out(data);
}

async function cmdHabitCheckin(id) {
  if (!id) die('Usage: habit checkin <id>');
  const data = await api('POST', `/api/game/habits/${encodeURIComponent(id)}/checkin`);
  out(data);
}

// --- Forecast ---
//
// `forecast` runs the forecast-board agent (Metaculus-style board across
// habits/tasks/quests/seasons/conditional, written to vault as JSON).
// `forecast --max=N` caps question count (1-10).

async function cmdForecast(subcommand, restArgs) {
  const passthrough = subcommand ? [subcommand, ...restArgs] : restArgs;
  return runAgent('forecast-board-agent.ts', passthrough);
}

function runAgent(scriptName, agentArgs) {
  const scriptPath = join(__dirname, scriptName);
  return new Promise((resolveSpawn, reject) => {
    const proc = spawn('npx', ['tsx', scriptPath, ...agentArgs], {
      stdio: 'inherit',
      env: { ...process.env },
    });
    proc.on('exit', (code) => (code === 0 ? resolveSpawn(undefined) : reject(new Error(`agent exited ${code}`))));
    proc.on('error', reject);
  });
}

// --- Reward ---

async function cmdRewardList(flags) {
  out(await api('GET', `/api/game/rewards${buildQs({ status: flags.status })}`));
}

async function cmdRewardRedeem(id) {
  if (!id) die('Usage: reward redeem <id>');
  const data = await api('POST', `/api/game/rewards/${encodeURIComponent(id)}/redeem`);
  out(data);
}

// --- Review ---

async function cmdReviewList(flags) {
  out(await api('GET', `/api/game/reviews${buildQs({ type: flags.type })}`));
}

// --- Journal ---

async function cmdJournalWeeklyList(flags) {
  out(await api('GET', `/api/game/journal/weekly${buildQs({ weekStart: flags['week-start'] })}`));
}

async function cmdJournalDailyList(flags) {
  out(await api('GET', `/api/game/journal/daily${buildQs({ date: flags.date })}`));
}

// --- Event ---

async function cmdEventList(flags) {
  out(await api('GET', `/api/game/events${buildQs({ type: flags.type, limit: flags.limit })}`));
}

// --- Knowledge Graph ---

async function cmdKGSearch(query) {
  if (!query) die('Usage: kg search <query>');
  out(await api('GET', `/api/kg/search${buildQs({ query })}`));
}

async function cmdKGValues(flags) {
  out(await api('GET', `/api/kg/values${buildQs({ minConfidence: flags['min-confidence'] })}`));
}

async function cmdKGPatterns(flags) {
  out(await api('GET', `/api/kg/patterns${buildQs({ days: flags.days })}`));
}

async function cmdKGGoals(flags) {
  out(await api('GET', `/api/kg/goals${buildQs({ status: flags.status })}`));
}

async function cmdKGAddNode(flags) {
  const now = new Date().toISOString();
  const node = {
    id: `kg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    type: flags.type || die('--type required (value, belief, pattern, skill, goal)'),
    label: flags.label || die('--label required'),
    description: flags.description || '',
    confidence: flags.confidence ? parseFloat(flags.confidence) : 0.5,
    status: flags.status || 'proposed',
    source: flags.source || 'inferred',
    tags: flags.tags ? flags.tags.split(',') : [],
    linkedEntities: [],
    createdAt: now,
    updatedAt: now,
  };
  out(await api('POST', '/api/kg/nodes', [node]));
}

async function cmdKGUpdateNode(id, flags) {
  if (!id) die('Usage: kg update-node <id> [--status confirmed] [--label "..."]');
  const body = {};
  if (flags.status) body.status = flags.status;
  if (flags.label) body.label = flags.label;
  if (flags.description) body.description = flags.description;
  if (flags.confidence) body.confidence = parseFloat(flags.confidence);
  if (flags.tags) body.tags = flags.tags.split(',');
  out(await api('PATCH', `/api/kg/nodes/${encodeURIComponent(id)}`, body));
}

async function cmdKGSynthesize(flags) {
  const body = {};
  if (flags.weeks !== undefined) body.weeks = Number(flags.weeks);
  if (flags.k !== undefined) body.k = Number(flags.k);
  const data = await api('POST', '/api/game/kg/synthesize', body);
  const { proposed = [], degraded = false } = data;
  if (proposed.length === 0) {
    console.log(`No patterns proposed (degraded: ${degraded})`);
  } else {
    for (const p of proposed) {
      console.log(`- ${p.label} (confidence: ${p.confidence ?? 'n/a'})`);
    }
    if (degraded) console.log('Warning: degraded mode — results may be incomplete');
  }
}

// --- Review Drafts ---

async function cmdReviewDraftList(flags) {
  out(await api('GET', `/api/game/review-drafts${buildQs({ status: flags.status, type: flags.type })}`));
}

async function cmdReviewDraftCreate(flags) {
  const body = {
    type: flags.type || die('--type required (daily, weekly)'),
    date: flags.date || die('--date required (YYYY-MM-DD)'),
  };
  if (flags.content) {
    try { body.content = JSON.parse(flags.content); } catch { body.content = { note: flags.content }; }
  }
  out(await api('POST', '/api/game/review-drafts', body));
}

async function cmdReviewDraftUpdate(id, flags) {
  if (!id) die('Usage: review-draft update <id> [--draftStatus saved]');
  const body = {};
  if (flags['draft-status'] || flags.draftStatus) body.draftStatus = flags['draft-status'] || flags.draftStatus;
  if (flags.content) {
    try { body.content = JSON.parse(flags.content); } catch { body.content = { note: flags.content }; }
  }
  if (flags.rating) body.rating = parseInt(flags.rating, 10);
  out(await api('PATCH', `/api/game/review-drafts/${encodeURIComponent(id)}`, body));
}

// ---------------------------------------------------------------------------
// Help
// ---------------------------------------------------------------------------

function printHelp() {
  console.log(`
Priaxis CLI — Agent-friendly interface for reading/editing game data

Usage: node scripts/cli/priaxis-cli.js <resource> <action> [args] [--flags]

Resources & Actions:
  overview                                   Summary of all active data

  season list [--status active]              List seasons
  season show <id>                           Show season details
  season create --name "..." [--category work] [--description "..."]
  season update <id> --status completed      Update season fields

  quest list [--season-id <id>] [--status active]
  quest show <id>
  quest create --title "..." [--season-id <id>] [--important]
  quest update <id> --deadline 2026-05-15

  task list [--quest-id <id>] [--status todo]
  task show <id>
  task create --name "..." [--quest-id <id>] [--important] [--effort quick|medium|long]
  task start <id>
  task complete <id>
  task update <id> --name "new name" --status in_progress


  habit list [--status active]               List habits
  habit show <id>                            Show habit details
  habit create --name "..." [--frequency-type daily] [--target-per-day 1]
  habit update <id> --active false           Update habit fields
  habit checkin <id>                         Check in on a habit

  reward list [--status available]           List rewards
  reward redeem <id>                         Redeem a reward

  review list [--type weekly]               List reviews

  journal weekly [--week-start 2024-01-01]  List weekly journal entries
  journal daily [--date 2024-01-01]         List daily journal entries

  event list [--type xp_gain] [--limit 20]  List game events

  kg search <query>                          Search KG nodes
  kg values [--min-confidence 0.5]           Get confirmed values
  kg patterns [--days 30]                    Get recent patterns
  kg goals [--status confirmed]              Get goals
  kg add-node --type value --label "..."     Add a KG node
  kg update-node <id> --status confirmed     Update a KG node
  kg synthesize [--weeks N] [--k N]          Synthesize patterns via DeepSeek agent

  review-draft list [--status pending]       List review drafts
  review-draft create --type daily --date YYYY-MM-DD  Create a draft
  review-draft update <id> --draftStatus saved        Update a draft

Environment:
  BRIDGE_URL    Bridge base URL (default: http://127.0.0.1:3002)
  BRIDGE_TOKEN  Auth token (reads from .env if not set)
`);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const argv = process.argv.slice(2);
  if (argv.length === 0 || argv[0] === 'help' || argv[0] === '--help' || argv[0] === '-h') {
    printHelp();
    return;
  }

  const { positional, flags } = parseArgs(argv);
  const [resource, action, ...rest] = positional;

  try {
    switch (resource) {
      case 'overview':
        await cmdOverview();
        break;

      case 'season':
        switch (action) {
          case 'list': await cmdSeasonList(flags); break;
          case 'show': await cmdSeasonShow(rest[0] || flags.id); break;
          case 'create': await cmdSeasonCreate(flags); break;
          case 'update': await cmdSeasonUpdate(rest[0] || flags.id, flags); break;
          default: die(`Unknown season action: ${action}. Use: list, show, create, update`);
        }
        break;

      case 'quest':
        switch (action) {
          case 'list': await cmdQuestList(flags); break;
          case 'show': await cmdQuestShow(rest[0] || flags.id); break;
          case 'create': await cmdQuestCreate(flags); break;
          case 'update': await cmdQuestUpdate(rest[0] || flags.id, flags); break;
          default: die(`Unknown quest action: ${action}. Use: list, show, create, update`);
        }
        break;

      case 'task':
        switch (action) {
          case 'list': await cmdTaskList(flags); break;
          case 'show': await cmdTaskShow(rest[0] || flags.id); break;
          case 'create': await cmdTaskCreate(flags); break;
          case 'update': await cmdTaskUpdate(rest[0] || flags.id, flags); break;
          case 'complete': await cmdTaskComplete(rest[0] || flags.id); break;
          case 'start': await cmdTaskStart(rest[0] || flags.id); break;
          case 'delete': await cmdTaskDelete(rest[0] || flags.id); break;
          default: die(`Unknown task action: ${action}. Use: list, show, create, update, start, complete, delete`);
        }
        break;


      case 'habit':
        switch (action) {
          case 'list': await cmdHabitList(flags); break;
          case 'show': await cmdHabitShow(rest[0] || flags.id); break;
          case 'create': await cmdHabitCreate(flags); break;
          case 'update': await cmdHabitUpdate(rest[0] || flags.id, flags); break;
          case 'checkin': await cmdHabitCheckin(rest[0] || flags.id); break;
          default: die(`Unknown habit action: ${action}. Use: list, show, create, update, checkin`);
        }
        break;

      case 'forecast':
        await cmdForecast(action, rest);
        break;

      case 'reward':
        switch (action) {
          case 'list': await cmdRewardList(flags); break;
          case 'redeem': await cmdRewardRedeem(rest[0] || flags.id); break;
          default: die(`Unknown reward action: ${action}. Use: list, redeem`);
        }
        break;

      case 'review':
        switch (action) {
          case 'list': await cmdReviewList(flags); break;
          default: die(`Unknown review action: ${action}. Use: list`);
        }
        break;

      case 'journal':
        switch (action) {
          case 'weekly': await cmdJournalWeeklyList(flags); break;
          case 'daily': await cmdJournalDailyList(flags); break;
          default: die(`Unknown journal action: ${action}. Use: weekly, daily`);
        }
        break;

      case 'event':
        switch (action) {
          case 'list': await cmdEventList(flags); break;
          default: die(`Unknown event action: ${action}. Use: list`);
        }
        break;

      case 'kg':
        switch (action) {
          case 'search': await cmdKGSearch(rest.join(' ')); break;
          case 'values': await cmdKGValues(flags); break;
          case 'patterns': await cmdKGPatterns(flags); break;
          case 'goals': await cmdKGGoals(flags); break;
          case 'add-node': await cmdKGAddNode(flags); break;
          case 'update-node': await cmdKGUpdateNode(rest[0] || flags.id, flags); break;
          case 'synthesize': await cmdKGSynthesize(flags); break;
          default: die(`Unknown kg action: ${action}. Use: search, values, patterns, goals, add-node, update-node, synthesize`);
        }
        break;

      case 'review-draft':
        switch (action) {
          case 'list': await cmdReviewDraftList(flags); break;
          case 'create': await cmdReviewDraftCreate(flags); break;
          case 'update': await cmdReviewDraftUpdate(rest[0] || flags.id, flags); break;
          default: die(`Unknown review-draft action: ${action}. Use: list, create, update`);
        }
        break;

      default:
        die(`Unknown resource: ${resource}. Use: overview, season, quest, task, habit, reward, review, journal, event, kg, review-draft`);
    }
  } catch (err) {
    die(err.message);
  }
}

main();
