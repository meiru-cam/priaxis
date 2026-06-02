/**
 * Sandbox Data Generator
 *
 * Generates a realistic fake dataset for sandbox testing.
 * Creates JSON files that match the shape Zustand's `persist` middleware expects.
 *
 * Usage:
 *   npx tsx scripts/harness/sandbox.ts init [--data-dir ./sandbox/test-001]
 */

import { writeFileSync, mkdirSync } from 'fs';
import { resolve, join } from 'path';

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const PROJECT_ROOT = resolve(import.meta.dirname, '../..');
const DEFAULT_DATA_DIR = join(PROJECT_ROOT, 'sandbox', 'test-001');

// ---------------------------------------------------------------------------
// ID generation
// ---------------------------------------------------------------------------

let _seq = 0;
function uid(prefix: string): string {
  _seq += 1;
  const ts = Date.now().toString(36);
  const r = Math.random().toString(36).slice(2, 6);
  return `${prefix}_${ts}${r}${_seq.toString(36)}`;
}

// ---------------------------------------------------------------------------
// Date helpers
// ---------------------------------------------------------------------------

const NOW = new Date();

function daysAgo(n: number): Date {
  const d = new Date(NOW);
  d.setDate(d.getDate() - n);
  return d;
}

function daysFromNow(n: number): Date {
  const d = new Date(NOW);
  d.setDate(d.getDate() + n);
  return d;
}

function iso(d: Date): string {
  return d.toISOString();
}

function dateKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addHours(d: Date, h: number): Date {
  const copy = new Date(d);
  copy.setTime(copy.getTime() + h * 3600 * 1000);
  return copy;
}

// ---------------------------------------------------------------------------
// Seasons (3)
// ---------------------------------------------------------------------------

const seasons = [
  {
    id: uid('season'),
    name: 'Career Acceleration',
    description:
      'Land a senior engineering role at a growth-stage startup by strengthening technical depth and visibility.',
    category: 'work',
    startDate: dateKey(daysAgo(45)),
    endDate: dateKey(daysFromNow(45)),
    status: 'active',
    level: 3,
    experience: 240,
    createdAt: iso(daysAgo(45)),
    importance: 'high',
    chapters: [] as unknown[],
  },
  {
    id: uid('season'),
    name: 'Body Recomposition',
    description:
      'Reduce body fat to 18% and build a consistent workout routine that fits around remote work.',
    category: 'health',
    startDate: dateKey(daysAgo(30)),
    endDate: dateKey(daysFromNow(60)),
    status: 'active',
    level: 2,
    experience: 120,
    createdAt: iso(daysAgo(30)),
    importance: 'high',
    chapters: [] as unknown[],
  },
  {
    id: uid('season'),
    name: 'Creative Momentum',
    description:
      'Publish 4 articles and ship one side project to rebuild creative output and personal brand.',
    category: 'hobby',
    startDate: dateKey(daysAgo(20)),
    endDate: dateKey(daysFromNow(70)),
    status: 'active',
    level: 1,
    experience: 60,
    createdAt: iso(daysAgo(20)),
    importance: 'medium',
    chapters: [] as unknown[],
  },
] as const;

type Season = (typeof seasons)[number] & { chapters: unknown[] };
const [workSeason, healthSeason, creativeSeason] = seasons as Season[];

// ---------------------------------------------------------------------------
// Chapters (2 per season = 6 total)
// ---------------------------------------------------------------------------

function makeChapter(
  order: number,
  title: string,
  description: string,
  status: string,
  progress: number,
  linkedQuests: string[],
  daysOffset = 0,
) {
  return {
    id: uid('chap'),
    title,
    description,
    order,
    progress,
    status,
    linkedQuests,
    estimatedDays: 21,
    startedAt: status !== 'locked' ? iso(daysAgo(20 - daysOffset)) : undefined,
    completedAt: status === 'completed' ? iso(daysAgo(5)) : undefined,
  };
}

// We'll fill linkedQuests after creating quests
const workChapter1 = makeChapter(1, 'Technical Depth Sprint', 'Deep-dive into system design and distributed systems fundamentals.', 'active', 55, [], 0);
const workChapter2 = makeChapter(2, 'Visibility & Networking', 'Build online presence through writing and conference talks.', 'locked', 0, [], 15);

const healthChapter1 = makeChapter(1, 'Nutrition Foundation', 'Establish a calorie-aware meal plan and cut processed food.', 'completed', 100, [], 0);
const healthChapter2 = makeChapter(2, 'Training Consistency', 'Hit 4 gym sessions per week for 6 consecutive weeks.', 'active', 40, [], 7);

const creativeChapter1 = makeChapter(1, 'Article Pipeline', 'Research, draft and publish 2 technical articles.', 'active', 30, [], 0);
const creativeChapter2 = makeChapter(2, 'Side Project Launch', 'Ship a minimal viable version of the CLI tool to GitHub.', 'locked', 0, [], 20);

workSeason.chapters = [workChapter1, workChapter2];
healthSeason.chapters = [healthChapter1, healthChapter2];
creativeSeason.chapters = [creativeChapter1, creativeChapter2];

// ---------------------------------------------------------------------------
// Quests (8 total: 3 work, 2 health, 3 creative)
// ---------------------------------------------------------------------------

function makeQuest(
  title: string,
  description: string,
  seasonId: string,
  chapterId: string,
  status: string,
  progress: number,
  importance: string,
  daysAgoCreated: number,
  deadlineIn: number | null,
) {
  return {
    id: uid('quest'),
    title,
    description,
    createdAt: iso(daysAgo(daysAgoCreated)),
    progressType: 'percentage',
    progress,
    progressTracking: {
      mode: 'hybrid',
      linkedTasksCount: 0,
      completedTasksCount: 0,
      autoProgress: progress,
      manualProgress: progress,
    },
    status,
    importance,
    seasonId,
    linkedChapterId: chapterId,
    deadline: deadlineIn !== null ? dateKey(daysFromNow(deadlineIn)) : undefined,
    startDate: dateKey(daysAgo(daysAgoCreated)),
    rewardXP: 200,
  };
}

const q1 = makeQuest('Master System Design Interviews', 'Complete Designing Data-Intensive Applications and solve 20 system design problems.', workSeason.id, workChapter1.id, 'active', 60, 'high', 40, 20);
const q2 = makeQuest('Build Distributed Cache PoC', 'Implement a Redis-backed distributed cache with consistent hashing in Go.', workSeason.id, workChapter1.id, 'active', 25, 'high', 25, 30);
const q3 = makeQuest('Tech Blog Relaunch', 'Redesign personal site and publish first two posts to rebuild audience.', workSeason.id, workChapter2.id, 'paused', 40, 'medium', 35, 60);
const q4 = makeQuest('Establish Macro Targets', 'Set and track daily protein/carb/fat targets using Cronometer for 30 days.', healthSeason.id, healthChapter1.id, 'completed', 100, 'high', 28, -5);
const q5 = makeQuest('Progressive Overload Program', 'Follow a 12-week strength program with progressive overload logging.', healthSeason.id, healthChapter2.id, 'active', 35, 'high', 18, 55);
const q6 = makeQuest('Write "Why Distributed Systems Are Hard"', 'Research, outline and publish a 2000-word technical article.', creativeSeason.id, creativeChapter1.id, 'active', 70, 'medium', 15, 8);
const q7 = makeQuest('Write "Building CLI Tools in TypeScript"', 'Create a beginner-friendly guide with code examples and publish on dev.to.', creativeSeason.id, creativeChapter1.id, 'active', 10, 'medium', 8, 25);
const q8 = makeQuest('Ship priaxis-cli v1.0', 'Package and release the CLI tool publicly with README, tests and npm publish.', creativeSeason.id, creativeChapter2.id, 'active', 5, 'high', 5, 45);

const quests = [q1, q2, q3, q4, q5, q6, q7, q8];

// Link chapters to quests
workChapter1.linkedQuests = [q1.id, q2.id];
workChapter2.linkedQuests = [q3.id];
healthChapter1.linkedQuests = [q4.id];
healthChapter2.linkedQuests = [q5.id];
creativeChapter1.linkedQuests = [q6.id, q7.id];
creativeChapter2.linkedQuests = [q8.id];

// Update quest progressTracking counts
q4.progressTracking.completedTasksCount = 8;
q4.progressTracking.linkedTasksCount = 8;
q6.progressTracking.linkedTasksCount = 5;
q6.progressTracking.completedTasksCount = 3;

// ---------------------------------------------------------------------------
// Tasks (40 total — various statuses)
// ---------------------------------------------------------------------------

type TaskStatus = 'todo' | 'in_progress' | 'completed';

function makeTask(
  name: string,
  questId: string | null,
  seasonId: string | null,
  status: TaskStatus,
  importance: string,
  effort: string,
  taskType: string,
  daysAgoCreated: number,
  deadlineIn: number | null,
  description?: string,
) {
  const completed = status === 'completed';
  return {
    id: uid('task'),
    name,
    description: description ?? '',
    completed,
    status,
    createdAt: iso(daysAgo(daysAgoCreated)),
    startedAt: status !== 'todo' ? iso(daysAgo(daysAgoCreated - 1)) : undefined,
    completedAt: completed ? iso(daysAgo(Math.max(0, daysAgoCreated - 2))) : undefined,
    linkType: questId ? 'mainQuest' : seasonId ? 'season' : 'none',
    linkedMainQuestId: questId ?? undefined,
    seasonId: seasonId ?? undefined,
    importance,
    effort,
    taskType,
    deadline: deadlineIn !== null ? dateKey(daysFromNow(deadlineIn)) : undefined,
    estimatedCosts: {
      energy: effort === 'light' ? 20 : effort === 'medium' ? 40 : 60,
      time: effort === 'light' ? 30 : effort === 'medium' ? 60 : 120,
    },
    pomodoroCount: status === 'completed' ? Math.floor(Math.random() * 4) + 1 : 0,
    pinned: false,
  };
}

const tasks = [
  // q1 — System Design (6 tasks)
  makeTask('Read DDIA chapters 1-3', q1.id, workSeason.id, 'completed', 'high', 'heavy', 'creative', 30, null, 'Foundations of reliable, scalable and maintainable applications.'),
  makeTask('Read DDIA chapters 4-6', q1.id, workSeason.id, 'completed', 'high', 'heavy', 'creative', 22, null),
  makeTask('Solve: Design URL shortener', q1.id, workSeason.id, 'completed', 'high', 'medium', 'creative', 18, null),
  makeTask('Solve: Design Twitter timeline', q1.id, workSeason.id, 'in_progress', 'high', 'medium', 'creative', 5, 4),
  makeTask('Read DDIA chapters 7-9 (transactions)', q1.id, workSeason.id, 'todo', 'high', 'heavy', 'creative', 2, 10),
  makeTask('Solve: Design distributed rate limiter', q1.id, workSeason.id, 'todo', 'medium', 'medium', 'creative', 1, 14),

  // q2 — Cache PoC (5 tasks)
  makeTask('Set up Go project structure and CI', q2.id, workSeason.id, 'completed', 'high', 'medium', 'tax', 20, null),
  makeTask('Implement consistent hashing ring', q2.id, workSeason.id, 'in_progress', 'high', 'heavy', 'creative', 8, 12),
  makeTask('Integrate Redis as backing store', q2.id, workSeason.id, 'todo', 'high', 'medium', 'creative', 3, 18),
  makeTask('Write benchmarks for cache hit rates', q2.id, workSeason.id, 'todo', 'medium', 'medium', 'creative', 1, 22),
  makeTask('Document API and publish to GitHub', q2.id, workSeason.id, 'todo', 'medium', 'light', 'maintenance', 0, 28),

  // q3 — Blog (3 tasks, quest paused)
  makeTask('Redesign site with Next.js and Tailwind', q3.id, workSeason.id, 'completed', 'medium', 'heavy', 'creative', 30, null),
  makeTask('Write "My Journey in Distributed Systems" draft', q3.id, workSeason.id, 'in_progress', 'medium', 'heavy', 'creative', 10, 6, 'Intro post covering 3 years of lessons.'),
  makeTask('Set up Plausible analytics', q3.id, workSeason.id, 'todo', 'low', 'light', 'maintenance', 7, -3), // OVERDUE

  // q4 — Nutrition (completed quest, 4 completed tasks)
  makeTask('Log meals in Cronometer for first week', q4.id, healthSeason.id, 'completed', 'high', 'light', 'maintenance', 28, null),
  makeTask('Meal prep Sunday batch cooking', q4.id, healthSeason.id, 'completed', 'high', 'medium', 'maintenance', 21, null),
  makeTask('Calculate TDEE and set calorie target', q4.id, healthSeason.id, 'completed', 'high', 'light', 'tax', 25, null),
  makeTask('Review 30-day macro trends with AI', q4.id, healthSeason.id, 'completed', 'medium', 'light', 'maintenance', 5, null),

  // q5 — Training (5 tasks)
  makeTask('Complete Week 1 training sessions (3×)', q5.id, healthSeason.id, 'completed', 'high', 'medium', 'maintenance', 18, null),
  makeTask('Complete Week 2 training sessions (4×)', q5.id, healthSeason.id, 'completed', 'high', 'medium', 'maintenance', 11, null),
  makeTask('Complete Week 3 training sessions (4×)', q5.id, healthSeason.id, 'in_progress', 'high', 'medium', 'maintenance', 4, 4),
  makeTask('Log body measurements at Week 3', q5.id, healthSeason.id, 'todo', 'medium', 'light', 'maintenance', 1, 5),
  makeTask('Adjust program weights for Week 4', q5.id, healthSeason.id, 'todo', 'medium', 'light', 'maintenance', 0, 8),

  // q6 — Article 1 (4 tasks)
  makeTask('Research distributed consensus algorithms', q6.id, creativeSeason.id, 'completed', 'medium', 'heavy', 'creative', 14, null),
  makeTask('Create article outline with 5 main sections', q6.id, creativeSeason.id, 'completed', 'medium', 'medium', 'creative', 10, null),
  makeTask('Write first draft (2000 words)', q6.id, creativeSeason.id, 'completed', 'high', 'heavy', 'creative', 6, null),
  makeTask('Edit and proofread final version', q6.id, creativeSeason.id, 'in_progress', 'high', 'medium', 'creative', 2, 2),

  // q7 — Article 2 (3 tasks)
  makeTask('Outline CLI article structure', q7.id, creativeSeason.id, 'completed', 'medium', 'light', 'creative', 7, null),
  makeTask('Write CLI article draft', q7.id, creativeSeason.id, 'todo', 'medium', 'heavy', 'creative', 2, 15),
  makeTask('Create code examples repo', q7.id, creativeSeason.id, 'todo', 'medium', 'medium', 'creative', 1, 18),

  // q8 — CLI tool (4 tasks)
  makeTask('Set up TypeScript project skeleton', q8.id, creativeSeason.id, 'completed', 'high', 'medium', 'creative', 5, null),
  makeTask('Implement core CLI commands', q8.id, creativeSeason.id, 'in_progress', 'high', 'heavy', 'creative', 3, 20),
  makeTask('Write README and usage docs', q8.id, creativeSeason.id, 'todo', 'medium', 'medium', 'maintenance', 1, 35),
  makeTask('Add tests and publish to npm', q8.id, creativeSeason.id, 'todo', 'high', 'medium', 'tax', 0, 40),

  // Standalone tasks (no quest, overdue examples included)
  makeTask('Reply to recruiter emails', null, workSeason.id, 'todo', 'high', 'light', 'tax', 3, -2, 'Three recruiters from last week.'), // OVERDUE
  makeTask('Weekly team sync prep', null, workSeason.id, 'completed', 'medium', 'light', 'maintenance', 7, null),
  makeTask('Run 5km — zone 2 cardio', null, healthSeason.id, 'completed', 'medium', 'light', 'maintenance', 3, null),
  makeTask('Grocery shop for week', null, null, 'todo', 'low', 'light', 'maintenance', 1, 1),
  makeTask('Book dentist appointment', null, null, 'todo', 'low', 'light', 'tax', 5, -4), // OVERDUE
  makeTask('Update LinkedIn headline and summary', null, workSeason.id, 'todo', 'medium', 'light', 'maintenance', 4, 7),
];

// ---------------------------------------------------------------------------
// Habits (10 total, 30 days completion history)
// ---------------------------------------------------------------------------

function makeHabitHistory(targetDays: number, fillRate: number): Record<string, { count: number; timestamps: string[] }> {
  const history: Record<string, { count: number; timestamps: string[] }> = {};
  for (let i = 0; i < 30; i++) {
    const d = daysAgo(29 - i);
    const key = dateKey(d);
    const completed = Math.random() < fillRate;
    if (completed) {
      const t = addHours(d, 7 + Math.floor(Math.random() * 12));
      history[key] = { count: 1, timestamps: [iso(t)] };
    }
  }
  return history;
}

function makeHabit(
  name: string,
  emoji: string,
  category: string,
  frequencyType: 'daily' | 'weekly',
  targetPerDay: number,
  seasonId: string,
  fillRate: number,
  description?: string,
) {
  const history = makeHabitHistory(30, fillRate);
  const completedDays = Object.keys(history).length;
  const streak = Math.min(completedDays, Math.floor(fillRate * 10));
  return {
    id: uid('habit'),
    name,
    description: description ?? '',
    emoji,
    category,
    frequencyType,
    targetPerDay,
    targetDaysPerWeek: frequencyType === 'weekly' ? 4 : undefined,
    streak,
    longestStreak: streak + Math.floor(Math.random() * 5),
    totalCompletions: completedDays,
    completionHistory: history,
    createdAt: iso(daysAgo(35)),
    active: true,
    estimatedDuration: 30,
    seasonId,
  };
}

const habits = [
  makeHabit('Morning workout', '🏋️', 'health', 'daily', 1, healthSeason.id, 0.75, 'Weight training or cardio session.'),
  makeHabit('Read 30 minutes', '📖', 'productivity', 'daily', 1, workSeason.id, 0.85, 'Technical books or research papers.'),
  makeHabit('Meditate 10 minutes', '🧘', 'mindfulness', 'daily', 1, healthSeason.id, 0.60),
  makeHabit('Track meals', '🍽️', 'health', 'daily', 1, healthSeason.id, 0.90, 'Log all meals in Cronometer.'),
  makeHabit('Daily standup note', '📝', 'productivity', 'daily', 1, workSeason.id, 0.80, 'Write 3 sentences on today\'s focus.'),
  makeHabit('Evening walk 20min', '🚶', 'health', 'daily', 1, healthSeason.id, 0.55),
  makeHabit('Cold shower', '🚿', 'health', 'daily', 1, healthSeason.id, 0.45),
  makeHabit('Write 200 words', '✍️', 'creativity', 'daily', 1, creativeSeason.id, 0.50, 'Any writing: article, notes, journal.'),
  makeHabit('Weekly review session', '🗓️', 'productivity', 'weekly', 1, workSeason.id, 0.70),
  makeHabit('Social connection', '💬', 'social', 'weekly', 1, creativeSeason.id, 0.60, 'Reach out to a friend or colleague.'),
];

// ---------------------------------------------------------------------------
// Weekly Goals (5)
// ---------------------------------------------------------------------------

const weekStart = dateKey(daysAgo(2)); // Monday-ish
const weekEnd = dateKey(daysFromNow(5));

function makeWeeklyGoal(name: string, progress: number, importance: string, status: 'active' | 'completed' | 'cancelled') {
  return {
    id: uid('wg'),
    name,
    progress,
    status,
    weekStartDate: weekStart,
    deadline: weekEnd,
    createdAt: iso(daysAgo(2)),
    completedAt: status === 'completed' ? iso(daysAgo(1)) : undefined,
    importance,
  };
}

const weeklyGoals = [
  makeWeeklyGoal('Finish DDIA chapters 7-9', 20, 'high', 'active'),
  makeWeeklyGoal('3 gym sessions this week', 67, 'high', 'active'),
  makeWeeklyGoal('Complete article edit and publish', 80, 'medium', 'active'),
  makeWeeklyGoal('Reply to all recruiter emails', 0, 'high', 'active'),
  makeWeeklyGoal('Set up analytics on blog', 100, 'low', 'completed'),
];

// ---------------------------------------------------------------------------
// Events (200+ spanning 30 days)
// ---------------------------------------------------------------------------

function makeEvent(
  type: string,
  entityType: string,
  entityId: string,
  entityName: string,
  timestamp: Date,
  details: Record<string, unknown> = {},
) {
  return {
    id: uid('evt'),
    type,
    timestamp: iso(timestamp),
    entity: { type: entityType, id: entityId, name: entityName },
    details,
    relations: { causes: [], causedBy: [], subevents: [], parentEvent: null, before: [], after: [], concurrent: [] },
    analysis: null,
  };
}

const events: unknown[] = [];

// Seed task completion events over 30 days
const completedTasks = tasks.filter(t => t.status === 'completed');
for (const t of completedTasks) {
  const completedAt = t.completedAt ? new Date(t.completedAt) : daysAgo(Math.floor(Math.random() * 20));
  events.push(makeEvent('task.created', 'task', t.id, t.name, new Date(t.createdAt)));
  events.push(makeEvent('task.completed', 'task', t.id, t.name, completedAt, { satisfaction: 3 + Math.floor(Math.random() * 3) }));
}

// In-progress and todo task creation events
const nonCompletedTasks = tasks.filter(t => t.status !== 'completed');
for (const t of nonCompletedTasks) {
  events.push(makeEvent('task.created', 'task', t.id, t.name, new Date(t.createdAt)));
  if (t.status === 'in_progress' && t.startedAt) {
    events.push(makeEvent('task.progress', 'task', t.id, t.name, new Date(t.startedAt)));
  }
}

// Quest events
for (const q of quests) {
  events.push(makeEvent('quest.created', 'quest', q.id, q.title, new Date(q.createdAt)));
  if (q.status === 'completed' && q.progressTracking) {
    events.push(makeEvent('quest.completed', 'quest', q.id, q.title, daysAgo(5), { progress: 100 }));
  }
  if (q.status === 'paused') {
    events.push(makeEvent('quest.paused', 'quest', q.id, q.title, daysAgo(10), { reason: 'Deprioritized for sprint focus' }));
  }
}

// Season creation events
for (const s of [workSeason, healthSeason, creativeSeason]) {
  events.push(makeEvent('season.created', 'season', s.id, s.name, new Date(s.createdAt)));
}

// Skill XP events spread across 30 days
const skillEntries = [
  ['magician', 'manifestation'], ['magician', 'beliefAlignment'], ['magician', 'energyAlchemy'],
  ['systemBalancer', 'teaming'], ['systemBalancer', 'karmaManagement'],
  ['observer', 'intuitionNavigation'], ['observer', 'selfCompassion'],
];
for (let i = 0; i < 60; i++) {
  const [cat, skill] = skillEntries[i % skillEntries.length];
  const d = daysAgo(Math.floor(Math.random() * 30));
  events.push(makeEvent('skill.xp', 'skill', `${cat}.${skill}`, `${cat}.${skill}`, addHours(d, Math.floor(Math.random() * 16))));
}

// Pomodoro events — ~4 per day for 30 days
for (let day = 0; day < 30; day++) {
  const sessionsToday = Math.floor(Math.random() * 3) + 2; // 2-4
  for (let s = 0; s < sessionsToday; s++) {
    const d = addHours(daysAgo(29 - day), 9 + s * 2);
    events.push(makeEvent('pomodoro.completed', 'task', 'pomodoro', 'Pomodoro Session', d, { duration: 25 }));
  }
}

// Reflection / belief events
const reflectionTexts = [
  'I notice I avoid tasks when I feel I might fail at them.',
  'Energy spikes after workout — schedule hard cognitive work post-gym.',
  'Breaking large tasks into sub-tasks reduces startup friction significantly.',
  'I tend to underestimate how long writing tasks take.',
  'Rest days improve next-day output quality measurably.',
];
for (let i = 0; i < reflectionTexts.length; i++) {
  events.push(makeEvent('reflection.started', 'state', 'reflection', 'Daily Reflection', daysAgo(i * 5 + 2), { note: reflectionTexts[i] }));
}

// Fill to 200+ with system / state events
while (events.length < 210) {
  const dayOffset = Math.floor(Math.random() * 30);
  events.push(makeEvent('state.changed', 'state', 'game', 'Game State', daysAgo(dayOffset), { type: 'daily_reset' }));
}

// Sort events descending by timestamp (newest first, as the store does)
events.sort((a: unknown, b: unknown) => {
  const ae = a as { timestamp: string };
  const be = b as { timestamp: string };
  return new Date(be.timestamp).getTime() - new Date(ae.timestamp).getTime();
});

// ---------------------------------------------------------------------------
// Game Store State (earthOnlineDataV3)
// ---------------------------------------------------------------------------

const gameStoreState = {
  // Player
  stats: { life: 72, intelligence: 88, spirit: 80, action: 65, agility: 55, charm: 68 },
  level: 8,
  experience: 3200,
  currentTitle: 'The Builder',
  unlockedTitles: ['The Builder', 'First Steps', 'Consistent One', 'The Seeker'],

  // Daily tasks
  dailyTasks: { shutdown: false, laugh: false, vision: true, walk: true, signal: false, log: false },
  lastReset: dateKey(NOW),
  dailyCareCompleted: false,

  // Tasks
  customTasks: tasks,
  archivedTasks: [],

  // Quests
  mainQuests: quests,
  archivedMainQuests: [],

  // Weekly goals
  weeklyGoals,
  archivedWeeklyGoals: [],

  // Habits
  habits,
  archivedHabits: [],

  // Progress logs
  progressLog: Array.from({ length: 30 }, (_, i) => ({
    date: dateKey(daysAgo(29 - i)),
    tasks: Math.floor(Math.random() * 5) + 1,
    experience: Math.floor(Math.random() * 100) + 20,
  })),
  taskLogs: completedTasks.slice(0, 15).map(t => ({
    type: 'complete',
    task: { id: t.id, name: t.name },
    timestamp: t.completedAt ?? iso(daysAgo(2)),
    reviewSatisfaction: 4,
  })),

  // Skills
  skills: {
    magician: {
      manifestation: { level: 3, xp: 45, maxXp: 100 },
      beliefAlignment: { level: 4, xp: 20, maxXp: 100 },
      energyAlchemy: { level: 3, xp: 70, maxXp: 100 },
    },
    systemBalancer: {
      teaming: { level: 2, xp: 55, maxXp: 100 },
      karmaManagement: { level: 5, xp: 10, maxXp: 100 },
      startupAlchemy: { level: 2, xp: 30, maxXp: 100 },
    },
    observer: {
      intuitionNavigation: { level: 4, xp: 80, maxXp: 100 },
      selfCompassion: { level: 3, xp: 40, maxXp: 100 },
      tripleVision: { level: 4, xp: 60, maxXp: 100 },
    },
  },

  beliefSystem: { mode: 'default', profileBeliefs: [] },
  loreProfile: {
    worldTheme: '现实冒险',
    playerArchetype: 'Builder',
    taboos: [],
    preferredTone: 'grounded',
    freeTextLore: 'A software engineer navigating career growth, health optimization, and creative output in parallel.',
    version: 1,
  },
  worldState: {
    epoch: 1,
    factions: [
      { id: 'guild_builders', name: 'Builders Guild', stance: 35, influence: 65 },
      { id: 'guild_scholars', name: 'Scholars Circle', stance: 15, influence: 50 },
    ],
    worldVariables: { stability: 65, momentum: 60, prosperity: 50 },
    activeWorldEvents: [],
    lastEvolutionAt: iso(daysAgo(1)),
  },
  progressionConfig: {
    taskTypeRules: {
      creative: {
        primarySkills: ['magician.manifestation', 'magician.energyAlchemy'],
        secondarySkills: ['observer.intuitionNavigation', 'observer.tripleVision'],
        attributeWeights: { action: 0.5, intelligence: 0.4, spirit: 0.3 },
      },
      tax: {
        primarySkills: ['systemBalancer.karmaManagement', 'systemBalancer.startupAlchemy'],
        secondarySkills: ['systemBalancer.teaming', 'magician.beliefAlignment'],
        attributeWeights: { agility: 0.5, intelligence: 0.4, action: 0.2 },
      },
      maintenance: {
        primarySkills: ['observer.selfCompassion', 'systemBalancer.teaming'],
        secondarySkills: ['magician.beliefAlignment', 'magician.energyAlchemy'],
        attributeWeights: { life: 0.5, charm: 0.4, agility: 0.2 },
      },
    },
    aiAdjustmentBounds: { min: 0.9, max: 1.1 },
    periodCaps: { dailySkillXpCap: 200, weeklySkillXpCap: 800, dailyAttrCap: 18 },
  },
  titleCatalog: { generatedTitles: [], unlockHistory: [] },
  orchestrationLog: [],

  // Pomodoro (embedded in game store)
  pomodoro: {
    completedToday: 3,
    lastPomodoroDate: dateKey(NOW),
    totalCompleted: 87,
    lastUsedTaskId: tasks.find(t => t.status === 'in_progress')?.id ?? null,
  },

  // Events
  events,
  eventMemories: { summaries: [], coreEvents: [] },

  // AI analysis
  aiAnalysisHistory: [],

  // Resources
  resources: {
    time: { total: 5220 },
    money: {
      balance: 8450,
      monthlyIncome: 12000,
      monthlyBudget: 8000,
      monthlySpent: 5200,
      monthlyNet: 6800,
      currentMonth: dateKey(NOW).slice(0, 7),
    },
    energy: {
      current: 72,
      lastUpdate: iso(NOW),
      lastSleepRecord: {
        date: dateKey(daysAgo(1)),
        bedTime: '23:15',
        wakeTime: '07:00',
        quality: 4,
        duration: 465,
        notes: 'Slept well, vivid dreams.',
      },
    },
  },
  resourceLogs: [],
  rewardActionLogs: [],
  dailyCompletionSnapshots: {},
  energyHistory: Array.from({ length: 14 }, (_, i) => ({
    date: dateKey(daysAgo(13 - i)),
    levels: [65 + Math.floor(Math.random() * 20)],
    average: 65 + Math.floor(Math.random() * 20),
  })),

  // Journals
  journals: [],

  // Rewards
  savedRewards: { quotes: [], knowledge: [], trivia: [], jokes: [], memes: [] },
  rewardPool: [],

  // Seasons
  currentSeason: null,
  activeSeasons: [workSeason, healthSeason, creativeSeason],
  seasonHistory: [],
  categories: [
    { id: 'work', name: '工作', nameEn: 'Work', icon: '💼', color: '#3b82f6' },
    { id: 'study', name: '学习', nameEn: 'Study', icon: '📚', color: '#10b981' },
    { id: 'life', name: '生活', nameEn: 'Life', icon: '🏠', color: '#f59e0b' },
    { id: 'health', name: '健康', nameEn: 'Health', icon: '💪', color: '#ef4444' },
    { id: 'hobby', name: '兴趣', nameEn: 'Hobby', icon: '🎨', color: '#8b5cf6' },
  ],
  restartWindows: [
    { id: 'restart_jan_1', monthDay: '01-01', label: 'New Year Restart', enabled: true },
    { id: 'restart_jun_18', monthDay: '06-18', label: 'Mid-Year Restart', enabled: true },
  ],
  restartExecutionLog: [],
  seasonArchivePacks: [],
  seasonLineage: [],
  transmigration: {
    permanentTitles: ['First Steps'],
    keyItems: [],
    unlockedSeasons: [],
    unlockedDungeons: [],
    totalLifetimeXP: 4800,
  },

  // Monitor
  monitor: {
    enabled: true,
    chartRange: 30,
    alertsEnabled: true,
    lastDailyReport: iso(daysAgo(1)),
    reportTime: 20,
    deadlineAlertTimes: [48, 24, 4],
  },

  // Questionnaires
  questionnaires: { history: [], statistics: {}, settings: {} },
};

// ---------------------------------------------------------------------------
// Planner Store State (earth-online-planner)
// ---------------------------------------------------------------------------

const plannerStoreState = {
  monitoring: { isActive: true, lastCheckTime: iso(daysAgo(0)), status: 'watching' },
  healthMetrics: {
    timeSinceLastCompletion: 120,
    todayCompletionRate: 60,
    todayCompletedCount: 3,
    todayTotalCount: 5,
    weightedCompletionRate: 65,
    overFocusScore: 15,
    overFocusSeason: null,
    neglectedSeasons: [],
    overdueTasksCount: 3,
    overdueQuestsCount: 0,
    overdueChaptersCount: 0,
    inconsistentDeadlinesCount: 1,
    deadlinePostponeMap: {},
    atRiskQuests: [
      {
        questId: q6.id,
        questTitle: q6.title,
        deadline: q6.deadline,
        currentProgress: 70,
        requiredDailyProgress: 7.5,
        riskLevel: 'medium',
        suggestedAction: 'accelerate',
      },
    ],
    weeklyTrend: 'improving',
    energyPattern: 'medium',
    overallStatus: 'yellow',
    statusReasons: ['3 overdue tasks', 'Article deadline approaching'],
    lastUpdated: iso(NOW),
  },
  designHealth: {
    staleDraftCount: 0,
    entitiesMissingBreakdownCount: 2,
    entitiesMissingDeadlineCount: 1,
    entitiesWithWeakDefinitionCount: 0,
    entitiesWithMisalignedTimeboxCount: 0,
    recentAIDesignFailures: 0,
    needsReviewItems: 1,
    overallStatus: 'yellow',
    statusReasons: ['2 quests missing task breakdown'],
    lastUpdated: iso(NOW),
  },
  monitorObservations: [
    {
      id: uid('obs'),
      type: 'overdue_tasks',
      title: '3 overdue tasks need attention',
      description: 'Tasks past their deadline: "Set up analytics on blog", "Reply to recruiter emails", "Book dentist appointment".',
      severity: 'medium',
      createdAt: iso(NOW),
      updatedAt: iso(NOW),
    },
  ],
  monitorInsights: [],
  resolvedMonitorInsights: [],
  monitorRecommendations: [],
  eventStream: [],
  triggers: [],
  currentIntervention: null,
  interventionHistory: [],
  conversation: { isOpen: false, style: 'nudge', source: 'user', messages: [], context: null },
  moscowSuggestions: {},
  reflections: [
    {
      id: uid('ref'),
      taskId: tasks[0].id,
      taskName: tasks[0].name,
      satisfactionScore: 4,
      energyState: 'medium',
      note: 'Good session, got through chapters faster than expected.',
      completedAt: iso(daysAgo(28)),
    },
  ],
  summaries: [],
  deadlinePostponeMap: {},
};

// ---------------------------------------------------------------------------
// UI Settings State (uiSettings)
// ---------------------------------------------------------------------------

const uiSettingsState = {
  theme: 'dark',
  lightThemeVariant: 'solarized',
  darkThemeVariant: 'tomorrow',
  language: 'en',
  activeTab: 'daily',
  playerInfoExpanded: true,
  taskViewMode: 'matrix',
  tabVisibility: {
    daily: true,
    quest: true,
    season: true,
    weekly: true,
    monitor: true,
    rewards: true,
    'spaced-repetition': true,
    reflection: true,
  },
  tabOrder: ['daily', 'quest', 'season', 'weekly', 'monitor', 'rewards', 'spaced-repetition', 'reflection'],
  sidebarCollapsed: false,
  notificationsEnabled: true,
};

// ---------------------------------------------------------------------------
// Chat Store State (earth-online-chat-storage-v3)
// ---------------------------------------------------------------------------

const chatStoreState = {
  sessions: [
    {
      id: uid('sess'),
      style: 'assistant',
      messages: [
        {
          id: uid('msg'),
          role: 'user',
          content: 'Help me prioritize my tasks for today.',
          timestamp: iso(daysAgo(1)),
        },
        {
          id: uid('msg'),
          role: 'assistant',
          content: 'Based on your current quests, I recommend focusing on editing the distributed systems article today — it\'s due in 2 days. After that, tackle the Twitter timeline system design problem for your interview prep.',
          timestamp: iso(addHours(daysAgo(1), 0.1)),
        },
      ],
      createdAt: new Date(daysAgo(1)).getTime(),
      lastUpdatedAt: new Date(addHours(daysAgo(1), 1)).getTime(),
      archived: false,
      preview: 'Help me prioritize my tasks for today.',
      source: 'user',
      intent: null,
      pendingMutation: null,
    },
  ],
  activeSessionId: null,
  activeStyle: 'assistant',
  lastGreetingTime: new Date(daysAgo(1)).getTime(),
  isLoading: false,
  error: null,
  isOpen: false,
  isMinimized: false,
  showHistory: false,
};

// ---------------------------------------------------------------------------
// Pomodoro Store State (pomodoroState)
// ---------------------------------------------------------------------------

const pomodoroStoreState = {
  timeLeft: 25 * 60,
  totalTime: 25 * 60,
  isRunning: false,
  linkedTaskId: null,
  linkedTaskName: null,
  startTime: null,
  endTime: null,
  completedToday: 3,
  totalCompleted: 87,
  lastPomodoroDate: new Date().toDateString(),
};

// ---------------------------------------------------------------------------
// Flashcard Store State (flashcard-storage)
// ---------------------------------------------------------------------------

const flashcardStoreState = {
  flashcards: [
    {
      id: uid('fc'),
      front: 'What is consistent hashing and why is it used in distributed systems?',
      back: 'Consistent hashing maps keys to nodes such that when nodes are added/removed, only K/n keys need to be remapped (K = keys, n = nodes). Used in distributed caches (Dynamo, Cassandra) to minimize reshuffling on topology changes.',
      deck: 'System Design',
      tags: ['distributed-systems', 'hashing'],
      createdAt: iso(daysAgo(20)),
      sourceFile: null,
    },
    {
      id: uid('fc'),
      front: 'What is the difference between eventual consistency and strong consistency?',
      back: 'Strong consistency: all reads reflect the latest write. Eventual consistency: all replicas converge to the same value eventually, but reads may return stale data. Strong = higher latency; Eventual = higher availability (CAP trade-off).',
      deck: 'System Design',
      tags: ['distributed-systems', 'consistency'],
      createdAt: iso(daysAgo(18)),
      sourceFile: null,
    },
    {
      id: uid('fc'),
      front: 'What does TDEE stand for and how is it calculated?',
      back: 'Total Daily Energy Expenditure. TDEE = BMR × Activity Factor. BMR (Mifflin-St Jeor for men): 10×weight(kg) + 6.25×height(cm) − 5×age + 5. Activity factors: sedentary 1.2, light 1.375, moderate 1.55, very active 1.725.',
      deck: 'Health & Fitness',
      tags: ['nutrition', 'fitness'],
      createdAt: iso(daysAgo(15)),
      sourceFile: null,
    },
  ],
  progress: {},
  decks: ['System Design', 'Health & Fitness'],
  settings: {
    newCardsPerDay: 10,
    reviewsPerDay: 50,
    easyBonus: 1.3,
    intervalModifier: 1.0,
    maximumInterval: 365,
    minimumEaseFactor: 1.3,
  },
  isLoading: false,
  error: null,
  errorCode: null,
  lastSync: iso(daysAgo(1)),
  session: null,
  showAnswer: false,
  showHint: false,
};

// ---------------------------------------------------------------------------
// SR Store State (sr-storage)
// ---------------------------------------------------------------------------

const srStoreState = {
  isConnected: false,
  isLoading: false,
  error: null,
  isReviewing: false,
  sessionCardsReviewed: 0,
  stats: {
    todayReviewed: 5,
    totalReviewed: 42,
    currentStreak: 7,
    lastReviewDate: dateKey(NOW),
  },
};

// ---------------------------------------------------------------------------
// Journal Store State (earth-online-journal)
// ---------------------------------------------------------------------------

const journalStoreState = {
  weeklyReviews: [
    {
      id: uid('wr'),
      weekStartDate: dateKey(daysAgo(9)),
      weekEndDate: dateKey(daysAgo(3)),
      wins: ['Finished DDIA chapters 4-6', 'Hit all 4 gym sessions', 'Published article outline'],
      challenges: ['Procrastinated on recruiter replies', 'Skipped 2 morning meditations'],
      improvements: ['Block 30 min on Monday morning for admin tasks'],
      energyRating: 4,
      focusRating: 3,
      overallRating: 4,
      completedAt: iso(daysAgo(3)),
      draft: false,
    },
  ],
  dailySuccessJournal: [
    {
      id: uid('ds'),
      date: dateKey(daysAgo(1)),
      wins: ['Finished system design problem', 'Hit the gym'],
      gratitude: 'Good sleep last night helped a lot.',
      intention: 'Edit the distributed systems article.',
      energyLevel: 4,
      createdAt: iso(daysAgo(1)),
    },
  ],
};

// ---------------------------------------------------------------------------
// File writer
// ---------------------------------------------------------------------------

function writeStore(dataDir: string, filename: string, state: unknown, version: number) {
  const payload = { state, version };
  const filepath = join(dataDir, filename);
  writeFileSync(filepath, JSON.stringify(payload, null, 2), 'utf-8');
  return filepath;
}

// ---------------------------------------------------------------------------
// CLI entry point
// ---------------------------------------------------------------------------

function parseArgs(args: string[]): { command: string; dataDir: string } {
  const cmdIndex = args.findIndex(a => a === 'init');
  const command = cmdIndex !== -1 ? 'init' : args[2] ?? '';
  let dataDir = DEFAULT_DATA_DIR;
  const ddIdx = args.indexOf('--data-dir');
  if (ddIdx !== -1 && args[ddIdx + 1]) {
    const raw = args[ddIdx + 1];
    dataDir = raw.startsWith('/') ? raw : resolve(process.cwd(), raw);
  }
  return { command, dataDir };
}

function main() {
  const { command, dataDir } = parseArgs(process.argv);

  if (command !== 'init') {
    console.error('Usage: npx tsx scripts/harness/sandbox.ts init [--data-dir <path>]');
    process.exit(1);
  }

  mkdirSync(dataDir, { recursive: true });
  console.log(`\nGenerating sandbox data → ${dataDir}\n`);

  const files = [
    { name: 'earthOnlineDataV3.json', state: gameStoreState, version: 12 },
    { name: 'earth-online-planner.json', state: plannerStoreState, version: 0 },
    { name: 'uiSettings.json', state: uiSettingsState, version: 0 },
    { name: 'earth-online-chat-storage-v3.json', state: chatStoreState, version: 0 },
    { name: 'pomodoroState.json', state: pomodoroStoreState, version: 0 },
    { name: 'flashcard-storage.json', state: flashcardStoreState, version: 0 },
    { name: 'sr-storage.json', state: srStoreState, version: 0 },
    { name: 'earth-online-journal.json', state: journalStoreState, version: 0 },
  ];

  for (const f of files) {
    const fp = writeStore(dataDir, f.name, f.state, f.version);
    console.log(`  ✓ ${f.name} (${fp})`);
  }

  // Summary
  const completedTaskCount = tasks.filter(t => t.status === 'completed').length;
  const inProgressTaskCount = tasks.filter(t => t.status === 'in_progress').length;
  const todoTaskCount = tasks.filter(t => t.status === 'todo').length;
  const overdueTaskCount = tasks.filter(t => t.deadline && new Date(t.deadline) < NOW && t.status !== 'completed').length;

  console.log('\n--- Generator stats ---');
  console.log(`  Seasons:     ${[workSeason, healthSeason, creativeSeason].length} (work, health, hobby)`);
  console.log(`  Chapters:    6 total (2 per season)`);
  console.log(`  Quests:      ${quests.length} (3 work, 2 health, 3 creative)`);
  console.log(`  Tasks:       ${tasks.length} total`);
  console.log(`               ${completedTaskCount} completed, ${inProgressTaskCount} in-progress, ${todoTaskCount} todo, ${overdueTaskCount} overdue`);
  console.log(`  Habits:      ${habits.length} (30-day history)`);
  console.log(`  Weekly goals:${weeklyGoals.length}`);
  console.log(`  Events:      ${events.length}`);
  console.log(`  Files:       ${files.length}`);
  console.log('\nDone.\n');
}

main();
