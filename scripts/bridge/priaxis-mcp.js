/**
 * Priaxis MCP Server
 *
 * Exposes Earth Online game data (seasons, quests, tasks) as native
 * MCP tools via JSON-RPC 2.0 over stdio. Calls the bridge REST API on port 3002.
 *
 * Prerequisites:
 *   - Bridge running: pm2 start ecosystem.config.cjs --only obsidian-bridge
 *   - Web app open (pushes state to bridge)
 */

import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------------------
// Logging (stderr only — stdout is reserved for JSON-RPC)
// ---------------------------------------------------------------------------

function log(...args) {
  console.error('[PriaxisMCP]', ...args);
}

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

function loadBridgeToken() {
  if (process.env.BRIDGE_TOKEN) return process.env.BRIDGE_TOKEN;
  try {
    const envPath = resolve(__dirname, '..', '..', '.env');
    const envContent = readFileSync(envPath, 'utf-8');
    const match = envContent.match(/^BRIDGE_TOKEN=(.+)$/m);
    if (match) return match[1].trim();
  } catch { /* ignore */ }
  return '';
}

const BRIDGE_URL = process.env.BRIDGE_URL || 'http://127.0.0.1:3002';
const BRIDGE_TOKEN = loadBridgeToken();

log(`Bridge: ${BRIDGE_URL}, token: ${BRIDGE_TOKEN ? 'set' : 'NOT SET'}`);

// ---------------------------------------------------------------------------
// HTTP helper (same pattern as priaxis-cli.mjs)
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
// Tool definitions
// ---------------------------------------------------------------------------

const TOOLS = [
  // Overview
  {
    name: 'priaxis_overview',
    description: 'Get a summary of the game state: active seasons, active quests, and task counts by status.',
    inputSchema: { type: 'object', properties: {}, required: [] },
  },

  // Seasons
  {
    name: 'priaxis_season_list',
    description: 'List all seasons. Optionally filter by status (active, paused, completed, archived).',
    inputSchema: {
      type: 'object',
      properties: {
        status: { type: 'string', description: 'Filter by status: active, paused, completed, archived' },
      },
    },
  },
  {
    name: 'priaxis_season_show',
    description: 'Show a single season with its linked quest details.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Season ID' },
      },
      required: ['id'],
    },
  },
  {
    name: 'priaxis_season_create',
    description: 'Create a new season (life goal container).',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Season name' },
        values: { type: 'array', items: { type: 'string' }, description: 'One or more values: career, curiosity, connect, finance, adventure' },
        category: { type: 'string', description: 'Legacy single category (stored as values[0]); prefer `values`' },
        description: { type: 'string' },
        start_date: { type: 'string', description: 'YYYY-MM-DD' },
        end_date: { type: 'string', description: 'YYYY-MM-DD' },
        important: { type: 'boolean', description: 'Mark as important (Eisenhower matrix)' },
        context: { type: 'string' },
        motivation: { type: 'string' },
        attainable: { type: 'string' },
      },
      required: ['name'],
    },
  },
  {
    name: 'priaxis_season_update',
    description: 'Update a season\'s fields (name, description, status, important, dates, etc.).',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Season ID' },
        name: { type: 'string' },
        description: { type: 'string' },
        values: { type: 'array', items: { type: 'string' }, description: 'One or more values: career, curiosity, connect, finance, adventure' },
        category: { type: 'string', description: 'Legacy single category (stored as values[0]); prefer `values`' },
        status: { type: 'string' },
        start_date: { type: 'string', description: 'YYYY-MM-DD' },
        end_date: { type: 'string', description: 'YYYY-MM-DD' },
        important: { type: 'boolean' },
        context: { type: 'string' },
        motivation: { type: 'string' },
        attainable: { type: 'string' },
      },
      required: ['id'],
    },
  },

  // Quests
  {
    name: 'priaxis_quest_list',
    description: 'List quests. Optionally filter by status or season_id.',
    inputSchema: {
      type: 'object',
      properties: {
        status: { type: 'string', description: 'Filter: active, paused, completed' },
        season_id: { type: 'string', description: 'Filter by season' },
      },
    },
  },
  {
    name: 'priaxis_quest_show',
    description: 'Show a single quest with its linked tasks.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Quest ID' },
      },
      required: ['id'],
    },
  },
  {
    name: 'priaxis_quest_create',
    description: 'Create a new quest (a sprint/project, usually 3-14 days).',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Quest title' },
        season_id: { type: 'string', description: 'Link to season' },
        important: { type: 'boolean', description: 'Mark as important (Eisenhower matrix)' },
        unlock_time: { type: 'string', description: 'YYYY-MM-DD — when the quest becomes active' },
        deadline: { type: 'string', description: 'YYYY-MM-DD' },
        definition_of_done: { type: 'string', description: 'Newline-separated bullet list. Each item auto-creates a linked task.' },
        context: { type: 'string', description: 'Advanced: free-text context (used by practice-sync for "skill:X" tags)' },
        reward: { type: 'string', description: 'Parseable reward text (e.g. "eat 1 hotpot"). Fires on completion.' },
      },
      required: ['title'],
    },
  },
  {
    name: 'priaxis_quest_update',
    description: 'Update a quest\'s fields. Progress is derived from linked tasks and not settable here.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Quest ID' },
        title: { type: 'string' },
        status: { type: 'string', description: 'active | paused | completed | archived' },
        important: { type: 'boolean' },
        unlock_time: { type: 'string', description: 'YYYY-MM-DD' },
        deadline: { type: 'string', description: 'YYYY-MM-DD' },
        definition_of_done: { type: 'string' },
        context: { type: 'string', description: 'Advanced: preserve "skill:X" tag when editing for practice-sync' },
        reward: { type: 'string' },
      },
      required: ['id'],
    },
  },

  // Tasks
  {
    name: 'priaxis_task_list',
    description: 'List tasks. Optionally filter by status, quest_id, or season_id.',
    inputSchema: {
      type: 'object',
      properties: {
        status: { type: 'string', description: 'Filter: todo, in_progress, completed' },
        quest_id: { type: 'string', description: 'Filter by quest' },
        season_id: { type: 'string', description: 'Filter by season' },
      },
    },
  },
  {
    name: 'priaxis_task_show',
    description: 'Show a single task with all its details.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Task ID' },
      },
      required: ['id'],
    },
  },
  {
    name: 'priaxis_task_create',
    description: 'Create a new task.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Task name' },
        quest_id: { type: 'string', description: 'Link to quest' },
        season_id: { type: 'string', description: 'Link to season' },
        important: { type: 'boolean', description: 'Mark as important (Eisenhower matrix)' },
        effort: { type: 'string', description: 'quick, medium, or long' },
        task_type: { type: 'string', description: 'creative, tax, or maintenance' },
        deadline: { type: 'string', description: 'YYYY-MM-DD' },
      },
      required: ['name'],
    },
  },
  {
    name: 'priaxis_task_update',
    description: 'Update a task\'s fields (name, status, important, effort, deadline, etc.).',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Task ID' },
        name: { type: 'string' },
        status: { type: 'string' },
        important: { type: 'boolean' },
        effort: { type: 'string' },
        task_type: { type: 'string' },
        deadline: { type: 'string', description: 'YYYY-MM-DD' },
        pinned: { type: 'boolean' },
      },
      required: ['id'],
    },
  },
  {
    name: 'priaxis_task_start',
    description: 'Start a task (sets status to in_progress).',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Task ID' },
      },
      required: ['id'],
    },
  },
  {
    name: 'priaxis_task_complete',
    description: 'Complete a task (sets status to completed).',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Task ID' },
      },
      required: ['id'],
    },
  },

  // Habits
  {
    name: 'priaxis_habit_list',
    description: 'List habits. Optionally filter by status (active, archived).',
    inputSchema: {
      type: 'object',
      properties: {
        status: { type: 'string', description: 'Filter: active, archived' },
      },
    },
  },
  {
    name: 'priaxis_habit_show',
    description: 'Show a single habit with all its details.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Habit ID' },
      },
      required: ['id'],
    },
  },
  {
    name: 'priaxis_habit_create',
    description: 'Create a new habit.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Habit name' },
        frequency_type: { type: 'string', description: 'daily or weekly' },
        target_per_day: { type: 'number', description: 'Target completions per day (daily habits)' },
        target_days_per_week: { type: 'number', description: 'Target days per week (weekly habits, when days_of_week is not set)' },
        days_of_week: { type: 'array', items: { type: 'number' }, description: 'Specific weekdays 0–6 (Sun=0) for weekly habits' },
        effort: { type: 'string', description: 'quick, medium, or long' },
        emoji: { type: 'string', description: 'Emoji icon for the habit' },
        season_id: { type: 'string', description: 'Link to season' },
        description: { type: 'string' },
        start_date: { type: 'string', description: 'Active window start (YYYY-MM-DD)' },
        end_date: { type: 'string', description: 'Active window end (YYYY-MM-DD)' },
        challenge_start_date: { type: 'string', description: 'Challenge start date (YYYY-MM-DD)' },
        challenge_window: { type: 'number', description: 'Challenge window in days (e.g. 120)' },
        challenge_target: { type: 'number', description: 'Target completions within window (e.g. 100)' },
      },
      required: ['name'],
    },
  },
  {
    name: 'priaxis_habit_update',
    description: 'Update a habit\'s fields (name, frequency, target, active status, etc.).',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Habit ID' },
        name: { type: 'string' },
        description: { type: 'string' },
        emoji: { type: 'string' },
        frequency_type: { type: 'string', description: 'daily or weekly' },
        target_per_day: { type: 'number' },
        target_days_per_week: { type: 'number' },
        days_of_week: { type: 'array', items: { type: 'number' }, description: 'Specific weekdays 0–6 (Sun=0)' },
        effort: { type: 'string', description: 'quick, medium, or long' },
        start_date: { type: 'string', description: 'Active window start (YYYY-MM-DD)' },
        end_date: { type: 'string', description: 'Active window end (YYYY-MM-DD)' },
        active: { type: 'boolean', description: 'Whether the habit is active' },
        season_id: { type: 'string' },
        reminder_time: { type: 'string', description: 'Reminder time (HH:MM)' },
        challenge_start_date: { type: 'string', description: 'Challenge start date (YYYY-MM-DD)' },
        challenge_round: { type: 'number', description: 'Current challenge round' },
        challenge_window: { type: 'number', description: 'Challenge window in days (e.g. 120)' },
        challenge_target: { type: 'number', description: 'Target completions within window (e.g. 100)' },
        challenge_carry_over: { type: 'number', description: 'Carry-over percentage from previous round (e.g. 60)' },
        equipped: { type: 'boolean', description: 'Whether habit is equipped (mastery achieved)' },
      },
      required: ['id'],
    },
  },
  {
    name: 'priaxis_habit_checkin',
    description: 'Check in (log a completion) for a habit.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Habit ID' },
      },
      required: ['id'],
    },
  },

  // Rewards
  {
    name: 'priaxis_reward_list',
    description: 'List rewards. Optionally filter by status (available, redeemed).',
    inputSchema: {
      type: 'object',
      properties: {
        status: { type: 'string', description: 'Filter: available, redeemed' },
      },
    },
  },
  {
    name: 'priaxis_reward_redeem',
    description: 'Redeem a reward (spend gold/points to claim it).',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Reward ID' },
      },
      required: ['id'],
    },
  },

  // Reviews
  {
    name: 'priaxis_review_list',
    description: 'List reviews. Optionally filter by type (task, quest).',
    inputSchema: {
      type: 'object',
      properties: {
        type: { type: 'string', description: 'Filter: task, quest' },
      },
    },
  },

  // Journal
  {
    name: 'priaxis_journal_weekly_list',
    description: 'List weekly journal entries. Optionally filter by week start date.',
    inputSchema: {
      type: 'object',
      properties: {
        week_start: { type: 'string', description: 'YYYY-MM-DD (Monday of the target week)' },
      },
    },
  },
  {
    name: 'priaxis_journal_daily_list',
    description: 'List daily journal entries. Optionally filter by date.',
    inputSchema: {
      type: 'object',
      properties: {
        date: { type: 'string', description: 'YYYY-MM-DD' },
      },
    },
  },

  // Events
  {
    name: 'priaxis_event_list',
    description: 'List game events. Optionally filter by type and limit results.',
    inputSchema: {
      type: 'object',
      properties: {
        type: { type: 'string', description: 'Event type filter' },
        limit: { type: 'number', description: 'Max number of events to return (default 50)' },
      },
    },
  },

  // Knowledge Graph
  {
    name: 'priaxis_kg_search',
    description: 'Search KG nodes by text query. Returns matching values, beliefs, patterns, skills, goals.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search text' },
        max_results: { type: 'number', description: 'Max results (default 20, max 100)' },
      },
      required: ['query'],
    },
  },
  {
    name: 'priaxis_kg_values',
    description: 'Get confirmed values from the knowledge graph.',
    inputSchema: {
      type: 'object',
      properties: {
        min_confidence: { type: 'number', description: 'Minimum confidence threshold (0-1, default 0)' },
      },
    },
  },
  {
    name: 'priaxis_kg_patterns',
    description: 'Get recent behavioral patterns from the knowledge graph.',
    inputSchema: {
      type: 'object',
      properties: {
        days: { type: 'number', description: 'Look back N days (default: all)' },
      },
    },
  },
  {
    name: 'priaxis_kg_goals',
    description: 'Get goals from the knowledge graph. Filter by status.',
    inputSchema: {
      type: 'object',
      properties: {
        status: { type: 'string', description: 'Filter by status: proposed, confirmed, rejected' },
      },
    },
  },
  {
    name: 'priaxis_kg_add_nodes',
    description: 'Add new KG nodes (values, beliefs, patterns, skills, goals). Auto-generates id and timestamps if missing.',
    inputSchema: {
      type: 'object',
      properties: {
        nodes: {
          type: 'array',
          description: 'Array of KG nodes to add',
          items: {
            type: 'object',
            properties: {
              type: { type: 'string', description: 'value, belief, pattern, skill, or goal' },
              label: { type: 'string', description: 'Short English label' },
              description: { type: 'string', description: 'Evidence or context' },
              confidence: { type: 'number', description: '0-1' },
              status: { type: 'string', description: 'proposed, confirmed, or rejected (default: proposed)' },
              source: { type: 'string', description: 'inferred or user (default: inferred)' },
              tags: { type: 'array', items: { type: 'string' }, description: 'Semantic tags' },
              linkedEntities: { type: 'array', items: { type: 'string' }, description: 'Linked game entity IDs' },
            },
            required: ['type', 'label'],
          },
        },
      },
      required: ['nodes'],
    },
  },
  {
    name: 'priaxis_kg_update_node',
    description: 'Update a KG node (change label, status, confidence, etc.).',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'KG node ID' },
        label: { type: 'string' },
        description: { type: 'string' },
        confidence: { type: 'number' },
        status: { type: 'string', description: 'proposed, confirmed, or rejected' },
        tags: { type: 'array', items: { type: 'string' } },
        linkedEntities: { type: 'array', items: { type: 'string' } },
      },
      required: ['id'],
    },
  },

  // Review Drafts
  {
    name: 'priaxis_review_draft_list',
    description: 'List review drafts. Optionally filter by status or type.',
    inputSchema: {
      type: 'object',
      properties: {
        status: { type: 'string', description: 'Filter by draftStatus: pending, reviewed, saved' },
        type: { type: 'string', description: 'Filter by type: daily, weekly' },
      },
    },
  },
  {
    name: 'priaxis_review_draft_create',
    description: 'Create an AI-generated review draft. Appears in the Reflection tab for user editing.',
    inputSchema: {
      type: 'object',
      properties: {
        type: { type: 'string', description: 'Review type: daily or weekly' },
        date: { type: 'string', description: 'YYYY-MM-DD (required)' },
        content: { type: 'object', description: 'Draft content (successJournal, analyticalReview, workPatterns, weeklyAnalysis)' },
        raw_input: { type: 'object', description: 'Raw input data used to generate the draft (for training)' },
      },
      required: ['type', 'date'],
    },
  },
  {
    name: 'priaxis_review_draft_update',
    description: 'Update a review draft (change status, content, add user edits).',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Draft ID' },
        draft_status: { type: 'string', description: 'pending, reviewed, or saved' },
        content: { type: 'object', description: 'Updated content' },
        user_final: { type: 'object', description: 'User-edited final version' },
        rating: { type: 'number', description: 'User rating of AI draft quality (1-5)' },
        fields_changed: { type: 'array', items: { type: 'string' }, description: 'Which fields the user modified' },
      },
      required: ['id'],
    },
  },
  {
    name: 'priaxis_memory_search',
    description: 'Search the personal case-bank (past weekly episodes + review verdicts) by semantic similarity. Returns top-k similar cases.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Natural-language situation to find precedents for' },
        k: { type: 'number', description: 'How many cases to return (default 3)' },
        filters: {
          type: 'object',
          description: 'Optional structured filters',
          properties: {
            kind: { type: 'string', description: 'verdict | episode' },
            period: { type: 'string', description: 'daily | weekly' },
            outcome: { type: 'string', description: 'accept | edit | reject' },
            dateFrom: { type: 'string', description: 'YYYY-MM-DD inclusive' },
            dateTo: { type: 'string', description: 'YYYY-MM-DD inclusive' },
          },
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'priaxis_kg_synthesize',
    description: 'Synthesize behavioural patterns from the case bank via DeepSeek agent (returns proposed KGNode patterns)',
    inputSchema: {
      type: 'object',
      properties: {
        weeks: { type: 'number', description: 'How many weeks of history to analyse (default: all)' },
        k: { type: 'number', description: 'Number of case-bank cases to retrieve per synthesis pass (default: 10)' },
      },
    },
  },
];

// ---------------------------------------------------------------------------
// snake_case → camelCase helper
// ---------------------------------------------------------------------------

function toCamelCase(key) {
  return key.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
}

function snakeToCamelBody(obj) {
  const result = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== null) {
      result[toCamelCase(k)] = v;
    }
  }
  return result;
}

// ---------------------------------------------------------------------------
// Tool handler — maps tool name → bridge REST API call
// ---------------------------------------------------------------------------

async function handleToolCall(name, args) {
  switch (name) {
    // Overview
    case 'priaxis_overview':
      return api('GET', '/api/game/overview');

    // Seasons
    case 'priaxis_season_list': {
      const params = new URLSearchParams();
      if (args.status) params.set('status', args.status);
      const qs = params.toString() ? `?${params}` : '';
      return api('GET', `/api/game/seasons${qs}`);
    }
    case 'priaxis_season_show':
      return api('GET', `/api/game/seasons/${args.id}`);
    case 'priaxis_season_create':
      return api('POST', '/api/game/seasons', snakeToCamelBody(args));
    case 'priaxis_season_update': {
      const { id, ...rest } = args;
      return api('PATCH', `/api/game/seasons/${id}`, snakeToCamelBody(rest));
    }

    // Quests
    case 'priaxis_quest_list': {
      const params = new URLSearchParams();
      if (args.status) params.set('status', args.status);
      if (args.season_id) params.set('seasonId', args.season_id);
      const qs = params.toString() ? `?${params}` : '';
      return api('GET', `/api/game/quests${qs}`);
    }
    case 'priaxis_quest_show':
      return api('GET', `/api/game/quests/${args.id}`);
    case 'priaxis_quest_create': {
      const body = snakeToCamelBody(args);
      return api('POST', '/api/game/quests', body);
    }
    case 'priaxis_quest_update': {
      const { id, ...rest } = args;
      return api('PATCH', `/api/game/quests/${id}`, snakeToCamelBody(rest));
    }

    // Tasks
    case 'priaxis_task_list': {
      const params = new URLSearchParams();
      if (args.status) params.set('status', args.status);
      if (args.quest_id) params.set('questId', args.quest_id);
      if (args.season_id) params.set('seasonId', args.season_id);
      const qs = params.toString() ? `?${params}` : '';
      return api('GET', `/api/game/tasks${qs}`);
    }
    case 'priaxis_task_show':
      return api('GET', `/api/game/tasks/${args.id}`);
    case 'priaxis_task_create': {
      const body = snakeToCamelBody(args);
      return api('POST', '/api/game/tasks', body);
    }
    case 'priaxis_task_update': {
      const { id, ...rest } = args;
      return api('PATCH', `/api/game/tasks/${id}`, snakeToCamelBody(rest));
    }
    case 'priaxis_task_start':
      return api('POST', `/api/game/tasks/${args.id}/start`);
    case 'priaxis_task_complete':
      return api('POST', `/api/game/tasks/${args.id}/complete`);

    // Habits
    case 'priaxis_habit_list': {
      const params = new URLSearchParams();
      if (args.status) params.set('status', args.status);
      const qs = params.toString() ? `?${params}` : '';
      return api('GET', `/api/game/habits${qs}`);
    }
    case 'priaxis_habit_show':
      return api('GET', `/api/game/habits/${args.id}`);
    case 'priaxis_habit_create':
      return api('POST', '/api/game/habits', snakeToCamelBody(args));
    case 'priaxis_habit_update': {
      const { id, ...rest } = args;
      return api('PATCH', `/api/game/habits/${id}`, snakeToCamelBody(rest));
    }
    case 'priaxis_habit_checkin':
      return api('POST', `/api/game/habits/${args.id}/checkin`);

    // Rewards
    case 'priaxis_reward_list': {
      const params = new URLSearchParams();
      if (args.status) params.set('status', args.status);
      const qs = params.toString() ? `?${params}` : '';
      return api('GET', `/api/game/rewards${qs}`);
    }
    case 'priaxis_reward_redeem':
      return api('POST', `/api/game/rewards/${args.id}/redeem`);

    // Reviews
    case 'priaxis_review_list': {
      const params = new URLSearchParams();
      if (args.type) params.set('type', args.type);
      const qs = params.toString() ? `?${params}` : '';
      return api('GET', `/api/game/reviews${qs}`);
    }

    // Journal
    case 'priaxis_journal_weekly_list': {
      const params = new URLSearchParams();
      if (args.week_start) params.set('weekStart', args.week_start);
      const qs = params.toString() ? `?${params}` : '';
      return api('GET', `/api/game/journal/weekly${qs}`);
    }
    case 'priaxis_journal_daily_list': {
      const params = new URLSearchParams();
      if (args.date) params.set('date', args.date);
      const qs = params.toString() ? `?${params}` : '';
      return api('GET', `/api/game/journal/daily${qs}`);
    }

    // Events
    case 'priaxis_event_list': {
      const params = new URLSearchParams();
      if (args.type) params.set('type', args.type);
      if (args.limit) params.set('limit', String(args.limit));
      const qs = params.toString() ? `?${params}` : '';
      return api('GET', `/api/game/events${qs}`);
    }

    // Knowledge Graph
    case 'priaxis_kg_search': {
      const params = new URLSearchParams();
      params.set('query', args.query);
      if (args.max_results) params.set('maxResults', String(args.max_results));
      return api('GET', `/api/kg/search?${params}`);
    }
    case 'priaxis_kg_values': {
      const params = new URLSearchParams();
      if (args.min_confidence != null) params.set('minConfidence', String(args.min_confidence));
      const qs = params.toString() ? `?${params}` : '';
      return api('GET', `/api/kg/values${qs}`);
    }
    case 'priaxis_kg_patterns': {
      const params = new URLSearchParams();
      if (args.days != null) params.set('days', String(args.days));
      const qs = params.toString() ? `?${params}` : '';
      return api('GET', `/api/kg/patterns${qs}`);
    }
    case 'priaxis_kg_goals': {
      const params = new URLSearchParams();
      if (args.status) params.set('status', args.status);
      const qs = params.toString() ? `?${params}` : '';
      return api('GET', `/api/kg/goals${qs}`);
    }
    case 'priaxis_kg_add_nodes': {
      const now = new Date().toISOString();
      const nodes = args.nodes.map((n) => ({
        id: n.id || `kg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        type: n.type,
        label: n.label,
        description: n.description || '',
        confidence: n.confidence ?? 0.5,
        status: n.status || 'proposed',
        source: n.source || 'inferred',
        tags: n.tags || [],
        linkedEntities: n.linkedEntities || [],
        createdAt: n.createdAt || now,
        updatedAt: n.updatedAt || now,
      }));
      return api('POST', '/api/kg/nodes', nodes);
    }
    case 'priaxis_kg_update_node': {
      const { id, ...rest } = args;
      return api('PATCH', `/api/kg/nodes/${id}`, rest);
    }

    // Review Drafts
    case 'priaxis_review_draft_list': {
      const params = new URLSearchParams();
      if (args.status) params.set('status', args.status);
      if (args.type) params.set('type', args.type);
      const qs = params.toString() ? `?${params}` : '';
      return api('GET', `/api/game/review-drafts${qs}`);
    }
    case 'priaxis_review_draft_create': {
      const body = { type: args.type, date: args.date };
      if (args.content) body.content = args.content;
      if (args.raw_input) body.rawInput = args.raw_input;
      return api('POST', '/api/game/review-drafts', body);
    }
    case 'priaxis_review_draft_update': {
      const { id, ...rest } = args;
      const body = {};
      if (rest.draft_status) body.draftStatus = rest.draft_status;
      if (rest.content) body.content = rest.content;
      if (rest.user_final) body.userFinal = rest.user_final;
      if (rest.rating != null) body.rating = rest.rating;
      if (rest.fields_changed) body.fieldsChanged = rest.fields_changed;
      return api('PATCH', `/api/game/review-drafts/${id}`, body);
    }

    case 'priaxis_memory_search':
      return api('POST', '/api/game/memory/search', {
        query: args.query, k: args.k, filters: args.filters,
      });

    case 'priaxis_kg_synthesize':
      return api('POST', '/api/game/kg/synthesize', {
        weeks: args.weeks, k: args.k,
      });

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

// ---------------------------------------------------------------------------
// JSON-RPC 2.0 handler
// ---------------------------------------------------------------------------

async function handleRequest(request) {
  const { method, params } = request;

  switch (method) {
    case 'initialize':
      return {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'priaxis-mcp', version: '1.0.0' },
      };

    case 'tools/list':
      return { tools: TOOLS };

    case 'tools/call': {
      const toolName = params.name;
      const toolArgs = params.arguments || {};
      log(`Calling: ${toolName}`, JSON.stringify(toolArgs));
      try {
        const result = await handleToolCall(toolName, toolArgs);
        return {
          content: [{ type: 'text', text: JSON.stringify(result) }],
        };
      } catch (err) {
        log(`Error in ${toolName}:`, err.message);
        return {
          content: [{ type: 'text', text: `Error: ${err.message}` }],
          isError: true,
        };
      }
    }

    case 'notifications/initialized':
      return null;

    default:
      log(`Unhandled method: ${method}`);
      return null;
  }
}

// ---------------------------------------------------------------------------
// Stdin/stdout transport (JSON-RPC over newline-delimited JSON)
// ---------------------------------------------------------------------------

process.stdin.setEncoding('utf8');

let buffer = '';

process.stdin.on('data', async (chunk) => {
  buffer += chunk;

  let newlineIndex;
  while ((newlineIndex = buffer.indexOf('\n')) !== -1) {
    const line = buffer.slice(0, newlineIndex);
    buffer = buffer.slice(newlineIndex + 1);

    if (line.trim()) {
      try {
        const request = JSON.parse(line);
        const result = await handleRequest(request);

        if (result !== null && request.id !== undefined && request.id !== null) {
          console.log(JSON.stringify({
            jsonrpc: '2.0',
            id: request.id,
            result,
          }));
        }
      } catch (error) {
        log('Error handling request:', error.message);
      }
    }
  }
});

log('Server running...');
