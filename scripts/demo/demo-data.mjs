const MS_PER_DAY = 24 * 60 * 60 * 1000;

function dateKey(offsetDays = 0) {
  return new Date(Date.now() + offsetDays * MS_PER_DAY).toISOString().slice(0, 10);
}

function iso(offsetDays = 0) {
  return new Date(Date.now() + offsetDays * MS_PER_DAY).toISOString();
}

function persist(state, version) {
  return JSON.stringify({ state, version });
}

export function buildDemoGameState() {
  const season = {
    id: 'demo-season-research-practice',
    name: 'Build a Research Practice',
    description: 'Turn weekly curiosity into a visible research cadence: observe, write, ship, and review.',
    category: 'curiosity',
    values: ['curiosity', 'career'],
    startDate: dateKey(-18),
    endDate: dateKey(72),
    status: 'active',
    createdAt: iso(-18),
    rewardTitle: 'Field Builder',
    rewardXP: 240,
    important: true,
    emoji: '🔭',
    context: 'A small public research rhythm is easier to sustain than sporadic large essays.',
    motivation: 'Create proof of work while learning what questions are worth pursuing.',
    reward: 'drink 1 matcha latte',
    attainable: 'Three focused sessions per week and one compact publishable note.',
  };

  const quest = {
    id: 'demo-quest-field-note',
    title: 'Publish a Small Field Note',
    description: 'Write and publish a compact observation note from this week’s experiments.',
    createdAt: iso(-12),
    progressType: 'percentage',
    progress: 67,
    progressTracking: {
      mode: 'hybrid',
      linkedTasksCount: 3,
      completedTasksCount: 2,
      autoProgress: 67,
      manualProgress: 65,
    },
    status: 'active',
    deadline: dateKey(8),
    startDate: dateKey(-12),
    important: true,
    seasonId: season.id,
    rewardTitle: 'Observer’s Note',
    rewardXP: 120,
    context: 'There are several raw observations, but they are not yet shaped into a reusable note.',
    motivation: 'Publishing a small note creates feedback without waiting for a perfect essay.',
    reward: 'rest 1 quiet reading hour',
    attainable: 'Reuse the existing outline and keep the final note under 900 words.',
    definitionOfDone: 'Draft outline; write 900 words; publish and link in the weekly review.',
    skills: ['Research Framing', 'Writing Cadence'],
  };

  const tasks = [
    {
      id: 'demo-task-outline',
      name: 'Outline the field note',
      description: 'Turn raw observations into three claims and one open question.',
      completed: true,
      status: 'completed',
      createdAt: iso(-3),
      completedAt: iso(-1),
      linkType: 'mainQuest',
      linkedMainQuestId: quest.id,
      linkedQuestId: quest.id,
      linkedSeasonId: season.id,
      seasonId: season.id,
      important: true,
      urgency: 'soon',
      effort: 'medium',
      taskType: 'creative',
      deadline: dateKey(0),
      estimatedCosts: { energy: 3, time: 45 },
      actualCosts: { energy: 3, time: 40 },
      pomodoroCount: 2,
      pinned: true,
      reward: 'drink 1 tea',
    },
    {
      id: 'demo-task-draft',
      name: 'Draft 900 words',
      description: 'Write the first complete draft without editing the opening twice.',
      completed: false,
      status: 'in_progress',
      startedAt: iso(0),
      createdAt: iso(-2),
      linkType: 'mainQuest',
      linkedMainQuestId: quest.id,
      linkedQuestId: quest.id,
      linkedSeasonId: season.id,
      seasonId: season.id,
      important: true,
      urgency: 'today',
      effort: 'long',
      taskType: 'creative',
      deadline: dateKey(1),
      estimatedCosts: { energy: 4, time: 90 },
      pomodoroCount: 1,
      pinned: true,
      checklist: [
        { id: 'demo-check-1', text: 'Write rough body', completed: true },
        { id: 'demo-check-2', text: 'Add one concrete observation', completed: false },
      ],
      reward: 'rest 1 screen-free walk',
    },
    {
      id: 'demo-task-review',
      name: 'Review the note with one friend',
      description: 'Ask for one confusing sentence and one useful sentence.',
      completed: false,
      status: 'todo',
      createdAt: iso(-1),
      linkType: 'mainQuest',
      linkedMainQuestId: quest.id,
      linkedQuestId: quest.id,
      linkedSeasonId: season.id,
      seasonId: season.id,
      important: false,
      urgency: 'this_week',
      effort: 'quick',
      taskType: 'tax',
      deadline: dateKey(4),
      estimatedCosts: { energy: 2, time: 20 },
      reward: 'eat 1 pastry',
    },
  ];

  const habits = [
    {
      id: 'demo-habit-morning-review',
      name: 'Morning review',
      description: 'Choose one important task before opening messages.',
      emoji: '🌅',
      frequencyType: 'daily',
      targetPerDay: 1,
      effort: 'quick',
      completionHistory: {
        [dateKey(-2)]: { count: 1, timestamps: [iso(-2)] },
        [dateKey(-1)]: { count: 1, timestamps: [iso(-1)] },
        [dateKey(0)]: { count: 1, timestamps: [iso(0)] },
      },
      createdAt: iso(-20),
      active: true,
      seasonId: season.id,
      equipped: true,
      reminderTime: '09:00',
    },
    {
      id: 'demo-habit-evening-log',
      name: 'Evening log',
      description: 'Capture one observation before the day disappears.',
      emoji: '📝',
      frequencyType: 'daily',
      targetPerDay: 1,
      effort: 'quick',
      completionHistory: {
        [dateKey(-3)]: { count: 1, timestamps: [iso(-3)] },
        [dateKey(-1)]: { count: 1, timestamps: [iso(-1)] },
      },
      createdAt: iso(-16),
      active: true,
      seasonId: season.id,
      reminderTime: '21:30',
    },
  ];

  const rewardPool = [
    {
      id: 'demo-reward-matcha',
      rawText: 'drink 1 matcha latte',
      verb: 'drink',
      object: 'matcha latte',
      quantity: 1,
      emoji: '🍵',
      sourceId: season.id,
      sourceType: 'season',
      status: 'available',
      createdAt: iso(-1),
      x: 18,
      y: 22,
      rotation: -4,
      zIndex: 2,
    },
    {
      id: 'demo-reward-reading-hour',
      rawText: 'rest 1 quiet reading hour',
      verb: 'rest',
      object: 'quiet reading hour',
      quantity: 1,
      emoji: '📚',
      sourceId: quest.id,
      sourceType: 'quest',
      status: 'available',
      createdAt: iso(-2),
      x: 54,
      y: 36,
      rotation: 3,
      zIndex: 3,
    },
    {
      id: 'demo-reward-tea',
      rawText: 'drink 1 tea',
      verb: 'drink',
      object: 'tea',
      quantity: 1,
      emoji: '🫖',
      sourceId: tasks[0].id,
      sourceType: 'task',
      status: 'redeemed',
      createdAt: iso(-5),
      redeemedAt: iso(-1),
      x: 32,
      y: 58,
      rotation: 2,
      zIndex: 1,
    },
  ];

  return {
    entities: {
      tasks,
      quests: [quest],
      seasons: [season],
      categories: [
        { id: 'career', name: '🚀 Career', nameEn: 'Career', icon: '🚀', color: '#268bd2' },
        { id: 'curiosity', name: '🔭 Curiosity', nameEn: 'Curiosity', icon: '🔭', color: '#6c71c4' },
        { id: 'connect', name: '🤝 Connect', nameEn: 'Connect', icon: '🤝', color: '#2aa198' },
        { id: 'finance', name: '💰 Finance', nameEn: 'Finance', icon: '💰', color: '#b58900' },
        { id: 'adventure', name: '🗺️ Adventure', nameEn: 'Adventure', icon: '🗺️', color: '#cb4b16' },
      ],
    },
    archive: { tasks: [], quests: [], habits: [], seasons: [] },
    recurring: { habits },
    seasonRestart: {
      windows: [
        { id: 'restart_jan_1', monthDay: '01-01', label: 'New Year Restart', enabled: false },
        { id: 'restart_jun_18', monthDay: '06-18', label: 'Mid-Year Restart', enabled: false },
      ],
      log: [],
      archivePacks: [],
      lineage: [],
    },
    profile: {
      skills: {
        registry: [
          { name: 'Research Framing', createdAt: iso(-30), emoji: '🔭', valueTag: 'curiosity' },
          { name: 'Writing Cadence', createdAt: iso(-24), emoji: '✍️', valueTag: 'career' },
          { name: 'Energy Stewardship', createdAt: iso(-18), emoji: '🌿', valueTag: 'adventure' },
        ],
        legacyArchived: true,
        valueTagsBackfillVersion: 1,
      },
      beliefs: { mode: 'default', profileBeliefs: [] },
      lore: {
        worldTheme: 'Earth Online',
        playerArchetype: 'Field Builder',
        taboos: [],
        preferredTone: 'grounded',
        freeTextLore: 'A real-world simulator for learning from action.',
        version: 1,
      },
    },
    execution: {
      events: [
        {
          id: 'demo-event-task-completed',
          timestamp: iso(-1),
          type: 'task.completed',
          entityId: tasks[0].id,
          entityName: tasks[0].name,
          metadata: { value: 'curiosity' },
        },
      ],
      dailySnapshots: {
        [dateKey(-1)]: {
          date: dateKey(-1),
          tasksCompleted: 1,
          tasksCreated: 2,
          completionRate: 0.5,
          frozenAt: iso(-1),
          source: 'fallback',
        },
      },
    },
    rewards: {
      pool: rewardPool,
      dailyText: 'rest 1 quiet reading hour',
      lastDailyDate: dateKey(-1),
    },
    system: {
      lastReset: new Date().toDateString(),
      version: 24,
    },
  };
}

export function buildDemoJournalState() {
  const weekKey = (() => {
    const d = new Date();
    const day = d.getDay() || 7;
    d.setDate(d.getDate() - day + 1);
    return d.toISOString().slice(0, 10);
  })();

  return {
    reviews: {
      day: [
        {
          id: 'demo-day-review',
          period: 'day',
          dateKey: dateKey(-1),
          createdAt: iso(-1),
          updatedAt: iso(-1),
          successes: [{ content: 'Finished the field-note outline', category: 'curiosity' }],
          gratitude: [{ content: 'A clear morning block', category: 'adventure' }],
          adventures: [{ content: 'Tested one small publishing constraint', category: 'career' }],
          excitements: [{ content: 'The note became clearer after cutting scope', category: 'curiosity' }],
          affirmation: 'Small honest loops compound.',
          mood: 'cool',
          energyLevel: 'medium',
        },
      ],
      week: [
        {
          id: 'demo-week-review',
          period: 'week',
          dateKey: weekKey,
          createdAt: iso(-1),
          updatedAt: iso(-1),
          successes: [{ content: 'Kept the research loop alive for three sessions', category: 'curiosity' }],
          gratitude: [{ content: 'Useful feedback arrived before the draft got large', category: 'connect' }],
          adventures: [{ content: 'Published smaller than planned and learned faster', category: 'career' }],
          excitements: [{ content: 'The forecast was most sensitive to one writing block', category: 'curiosity' }],
        },
      ],
      month: [],
      quarter: [],
      year: [],
    },
    reports: { day: [], week: [], month: [], quarter: [], year: [] },
    legacyWeeklyReviews: [],
    reviewDrafts: [],
  };
}

export function buildDemoUIState() {
  return {
    theme: 'light',
    lightThemeVariant: 'solarized',
    darkThemeVariant: 'solarized',
    language: 'en',
    fontSize: 'normal',
    activeTab: 'daily',
    previousTab: null,
    playerInfoExpanded: true,
    taskViewMode: 'list',
    tabVisibility: {
      daily: true,
      quest: true,
      season: true,
      forecast: true,
      rewards: true,
      reflection: true,
    },
    tabOrder: ['daily', 'quest', 'season', 'rewards', 'reflection', 'forecast'],
    openModals: [],
    sidebarCollapsed: false,
    notificationsEnabled: false,
    aiIntent: null,
    lastReflectionPeriod: 'week',
  };
}

export function buildDemoForecastBoard() {
  const generatedAt = iso(0);
  return {
    generatedAt,
    modelId: 'demo-forecastor',
    traceId: 'demo-trace',
    forecasts: [
      {
        id: 'demo-forecast-focused-sessions',
        question: 'Will I complete at least 4 focused research sessions this week?',
        type: 'quest',
        linkedEntities: [
          { kind: 'quest', id: 'demo-quest-field-note', name: 'Publish a Small Field Note' },
          { kind: 'habit', id: 'demo-habit-morning-review', name: 'Morning review' },
          { kind: 'pattern', id: 'demo-pattern-small-loops', name: 'Small loops compound' },
        ],
        horizon: { until: dateKey(7), days: 7 },
        probability: 0.68,
        userEstimate: 0.72,
        rationale: 'Two sessions are already anchored by the morning review habit. The main risk is letting the draft expand beyond the intended field-note scope.',
        evidence: [
          '2 of 3 linked tasks are already started or complete.',
          'Morning review has been checked in 3 days in a row.',
          'The remaining task has a clear 900-word definition of done.',
        ],
        swing: 0.31,
        swingAction: {
          description: 'Block one 90-minute writing session before opening messages tomorrow.',
          pIfDone: 0.81,
          pIfNotDone: 0.50,
        },
        generatedAt,
      },
      {
        id: 'demo-forecast-reward-redeem',
        question: 'Will I redeem a non-food reward after publishing the note?',
        type: 'conditional',
        linkedEntities: [
          { kind: 'quest', id: 'demo-quest-field-note', name: 'Publish a Small Field Note' },
          { kind: 'value', id: 'adventure', name: 'Adventure' },
        ],
        horizon: { until: dateKey(10), days: 10 },
        probability: 0.56,
        rationale: 'The reward board already contains a quiet reading hour, but food and drink rewards are easier to execute immediately.',
        evidence: [
          'Two available rewards are visible on the board.',
          'One previous tea reward was redeemed after completing the outline.',
        ],
        swing: 0.18,
        swingAction: {
          description: 'Place the reading-hour reward at the top of the reward board before the note is published.',
          pIfDone: 0.66,
          pIfNotDone: 0.48,
        },
        generatedAt,
      },
      {
        id: 'demo-forecast-season-pace',
        question: 'Will the research season stay on pace through the next weekly review?',
        type: 'season',
        linkedEntities: [
          { kind: 'season', id: 'demo-season-research-practice', name: 'Build a Research Practice' },
        ],
        horizon: { until: dateKey(14), days: 14 },
        probability: 0.61,
        rationale: 'The season has one active quest with a narrow scope. Pace improves if the field note ships before adding a second public-output quest.',
        evidence: [
          'Current quest progress is 67%.',
          'The season has 72 days left.',
          'No paused quests are blocking the active path.',
        ],
        swing: 0.22,
        generatedAt,
        resolvedAt: iso(-1),
        actualOutcome: true,
      },
    ],
  };
}

export function buildDemoStores() {
  return {
    'priaxis:game': persist(buildDemoGameState(), 24),
    'priaxis:journal': persist(buildDemoJournalState(), 2),
    'priaxis:ui': persist(buildDemoUIState(), 1),
    'priaxis:pomodoro': persist({
      isRunning: false,
      mode: 'work',
      timeRemaining: 25 * 60,
      linkedTaskId: 'demo-task-draft',
      linkedTaskName: 'Draft 900 words',
      sessionCount: 1,
      todayCount: 1,
      settings: { workDuration: 25, shortBreakDuration: 5, longBreakDuration: 15, sessionsUntilLongBreak: 4 },
    }, 0),
  };
}

export function buildLocalStorageInitScript() {
  const stores = buildDemoStores();
  return Object.entries(stores)
    .map(([key, value]) => `localStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(value)});`)
    .join('\n');
}

export function assertDemoDataIsPublicOnly() {
  const serialized = JSON.stringify({
    stores: buildDemoStores(),
    forecasts: buildDemoForecastBoard(),
  });
  const blockedPatterns = [
    /zhangmeiru/i,
    /meiru/i,
    /Downloads\/earth-online-game/i,
    /private\/tmp/i,
    /Claude session/i,
    /LLMs-from-scratch/i,
  ];
  for (const pattern of blockedPatterns) {
    if (pattern.test(serialized)) {
      throw new Error(`Demo fixture contains blocked private marker: ${pattern}`);
    }
  }
}
