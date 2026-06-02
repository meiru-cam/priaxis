# Priaxis

**Earth Online — a real-world simulator for self-knowledge.**

Priaxis is a **real-world simulator** for self-knowledge — a personal task and goal management system designed to help you understand who you are, what you actually do, and how accurate your self-model is. It pairs a values-aligned goal hierarchy with process-reward gamification, calibration-grounded forecasting, and structured reflection.

The name **Priaxis** comes from **Priority + Praxis**. Priority means focusing on what matters first — the spirit behind Pareto's 80/20 principle, Eisenhower prioritization, and SMART goal setting. Praxis (Greek: πρᾶξις) means action, practice, and turning ideas into execution. Together, Priaxis means **focused action**: identify the most important work, then execute it deliberately. Earth Online is the frame around it — treating ordinary life as the game world, with tasks, quests, seasons, forecasts, and reflections as instruments for seeing yourself more accurately.

## Demo

The screenshots below use a curated demo state, not personal user data. Regenerate them with `npm run demo:capture`.

![Priaxis demo flow](docs/assets/demo/priaxis-demo.gif)

| Daily | Season | Forecast |
|---|---|---|
| ![Daily task dashboard](docs/assets/demo/daily.png) | ![Season planning board](docs/assets/demo/season.png) | ![Forecast board](docs/assets/demo/forecast.png) |

| Quests | Rewards | Reflection |
|---|---|---|
| ![Quest list](docs/assets/demo/quest.png) | ![Reward board](docs/assets/demo/rewards.png) | ![Reflection tab](docs/assets/demo/reflection.png) |

Video version: [`priaxis-demo.webm`](docs/assets/demo/priaxis-demo.webm).

## Design philosophy

Priaxis is not a gamified todo list. Every feature is tested against one frame: *does this serve self-knowledge, or is it gamification dust?*

**The hierarchy (top → bottom):**

1. **Values** — what you want and value most. The "why."
2. **Seasons** — multi-month themes/bets aligned to values. The "where."
3. **Quests** — SMART, achievable goals over weeks–months. The "what."
4. **Tasks** — atomic actions. The "how."

**Three feedback loops:**

- **Skills XP — process reward.** Captures learning during the journey, regardless of whether the quest "succeeded." Personal skill registry (capped, real-world phrases — not RPG archetypes), auto-classified per-quest by an LLM. Even a quest that ends short of its target leaves growth behind, and the ticker shows it.
- **Forecast — calibration.** The system predicts. You read it and ask: *is this what I'd predict? is this what I want?* When the prediction surprises you, calibrate your beliefs or your actions. Calibration ring + Brier score live inside the Forecast tab.
- **Reflection — learning.** Period-aware user-written reviews (Day / Week / Month / Quarter / Year), each with prompts shaped to the time scale. Reflection is separate from forecast; one is what you write, one is what the system reads back.

**Workload Guard, not energy bar.** A passive resource ledger doesn't prevent overwork — active intervention does. Plan-time warnings when the day exceeds healthy focus minutes; soft confirmations beyond pomo budgets; end-of-day stop signals. `taskType` (creative / tax / maintenance) feeds balance hints — a healthy day mixes all three rather than stacking pure creative work.

**Bounded personalization.** Skills are real-world phrases tied to your actual quests, capped at ~12 to prevent the LLM-exploded sprawl of past attempts. The system reuses your existing skill names by default and asks before adding a 13th.

**Honest math.** No daily/weekly XP caps. If you actually did 30 hours of deep work, the simulator must not lie back at you. The XP formula is three multipliers — importance × effort × pomos — and that's it.

## Tabs

| Route | What |
|---|---|
| `/daily` | Daily tasks (Eisenhower matrix), inline habit strip, journal modal |
| `/season` | Season grid + detail drawer, quest management |
| `/quest` | Quest list page (kept as its own route alongside `/season`) |
| `/forecast` | Forecast board with Open / Resolved questions, trajectory map, KG right rail, calibration, and estimate/resolution detail modal |
| `/rewards` | Reward sticker board |
| `/reflection` | Period-aware reviews (Day / Week / Month / Quarter / Year), calendar heatmap, draft review entry points |

Redirects: `/weekly` → `/reflection?period=week` (v1.4 merge), `/command-center` → `/season?view=timeline`, `/kg` → `/forecast` (KG is now embedded in the Forecast right rail).

Removed tabs: AI Hub, Council, Profile (level/XP), Spaced-Repetition, standalone Recurring page. The `RecurringTask` entity was fully merged into `Habit` in v1.9 (v22 migration); habits with non-daily cadences now cover what recurring tasks used to.

The system-wide monitor (observations + recommendations + interventions) is surfaced as a compact `StatusIndicator` in the global `AppHeader`, not inside any single tab.

## Tech Stack

- **Frontend:** React 19 + TypeScript + Vite
- **State:** Zustand (13 slices in the main game store, 5 standalone stores), Immer for complex mutations
- **Styling:** styled-components, 4 themes (Solarized Light/Dark, Tomorrow Night Blue, VS Dark)
- **AI:** Claude Agent SDK via local MCP bridge — uses your local Claude OAuth, no API key needed
- **Tests:** vitest (unit + features projects, jsdom for component tests), Playwright for e2e

## Architecture (short)

### System & data flow

The app is a browser front end backed by a local Node **bridge**; agents, the MCP server, and the CLI all talk to the bridge, and a **data flywheel** turns behavioural logs into retrievable memory.

```mermaid
flowchart TB
    subgraph Browser["Browser :3001 (Vite/React)"]
        UI[React app + Zustand stores<br/>game · UI · journal · KG]
        LS[(localStorage<br/>priaxis:* stores)]
        UI <--> LS
    end

    subgraph Bridge["Bridge :3002 (Node/Express)"]
        STATE[In-memory state + snapshot]
        REST["REST: /api/game/state · overview<br/>· forecasts/board · memory/search<br/>· telemetry · verdicts"]
        CLAUDE["/ai/claude/query → Claude Agent SDK"]
        DEEPSEEK["/ai/deepseek/query → DeepSeek loop"]
    end

    subgraph Corpora["runs/ — telemetry corpora"]
        SNAP[(bridge-snapshots)]
        EVENTS[(events)]
        LLM[(llm-calls)]
        VERD[(verdicts)]
        FCAST[(forecasts/board.json)]
        CASES[(cases/index.jsonl)]
    end

    subgraph Memory["Memory System"]
        BUILD[memory-build-agent<br/>nightly 22:00]
        SEARCH[search-core<br/>cosine + filter]
    end

    OLLAMA[["Ollama :11434<br/>nomic-embed-text"]]
    REVIEW[review-agent · DeepSeek]
    FORECAST[forecast-board-agent · Claude]
    MCP[priaxis-mcp · MCP tools]
    CLI[priaxis-cli]

    UI <-->|push/pull + SSE| REST
    REST --> STATE --> SNAP
    REST -->|telemetry + bridge mutations| EVENTS
    REST <-->|forecast board| FCAST
    CLAUDE --> LLM
    DEEPSEEK --> LLM
    REVIEW --> DEEPSEEK
    FORECAST --> CLAUDE --> FCAST
    REVIEW -->|verdict| VERD
    BUILD --> EVENTS & VERD & LLM
    BUILD --> OLLAMA
    BUILD --> CASES
    REVIEW -->|precedent| SEARCH --> CASES
    MCP & CLI --> REST
```

- **Source of truth** is the browser's `localStorage` (`priaxis:game` for game data, plus `priaxis:ui`, `priaxis:journal`, `priaxis:kg`, `priaxis:pomodoro`, `priaxis:planner`). The app pushes state to the bridge, which keeps an in-memory copy + a disk snapshot (`runs/bridge-snapshots/state-snapshot.json`) for the CLI/MCP/agents to read. A pre-hydration shim copies legacy keys such as `earthOnlineDataV3` into the new `priaxis:*` namespace once; those legacy names are migration notes, not current storage names.
- **Two LLM lanes:** `review-agent` runs on DeepSeek; `forecast-board-agent` and in-app Claude calls use the Claude Agent SDK (local subscription).
- **Forecast board:** `forecast-board-agent` writes `runs/forecasts/board.json`; the UI reads it through `GET /api/game/forecasts/board` and patches user estimates/resolutions back through the bridge.
- **Memory flywheel:** behavioural `events`, agent `llm-calls`, and review `verdicts` are built nightly into an embedded case bank (`runs/cases/index.jsonl`, local Ollama embeddings), which the weekly reviewer queries for past precedent.

### State management — 13 slices

`src/stores/game-store.ts` composes 13 slices:

| Slice | Responsibility |
|---|---|
| `task-slice` | Task CRUD, completion, archiving |
| `quest-slice` | Quest CRUD, archiving |
| `season-slice` | Season management, lineage |
| `progress-slice` | Progress propagation: task → quest → season |
| `habit-slice` | Habits + check-ins + streaks; absorbed the old `recurring-slice` in v1.9 (v22) |
| `weekly-slice` | Weekly goals |
| `personal-skills-slice` | Per-skill real-world XP registry (capped at ~12); replaced the old game-metaphor `skills` tree in v1.2 |
| `category-slice`, `event-slice`, `resource-slice`, `experience-slice` (write-frozen — see v2.0 rebuild plan in ROADMAP), `title-reward-slice`, `system-slice` | Supporting domains |

Standalone stores: `ui-store`, `pomodoro-store`, `planner-store`, `journal-store`, `kg-store`. Persistence uses `localStorage` keys in the `priaxis:*` namespace (`priaxis:game`, `priaxis:ui`, `priaxis:pomodoro`, `priaxis:planner`, `priaxis:journal`, `priaxis:kg`).

### Local data and exports

Priaxis stores the live app state in the browser's `localStorage`; it is local to the browser profile and is not synced to a server by this repo. The bridge mirrors data to local files so scripts, MCP tools, forecasts, and memory jobs can read it.

| Data | Where it lives | Export format |
|---|---|---|
| App backup | `localStorage` keys `priaxis:*` | Settings -> Data Management -> Export downloads `priaxis-backup-YYYY-MM-DD.json` |
| Bridge snapshot | `runs/bridge-snapshots/state-snapshot.json` | JSON mirror for CLI/MCP/agents; overwritten as state changes |
| Forecast board | `runs/forecasts/board.json` | JSON board generated/patched through the bridge |
| Event logs | `runs/events/YYYY-MM/DD.jsonl` | JSONL, one event per line |
| LLM call logs | `runs/llm-calls/YYYY-MM/DD.jsonl` | JSONL, one agent run per line |
| Daily affirmations | `runs/affirmations.jsonl` | JSONL append-only cache |

The in-app backup is JSON because it is meant for restore/import. JSONL files under `runs/` are operational logs and training/memory corpora; they are local, gitignored runtime files. There is not currently an in-app button to download all JSONL logs as a zip.

### i18n — single file

All UI strings live in `src/lib/i18n/translations.ts`:

```typescript
const translations = {
  'my.new_key': { zh: '中文文案', en: 'English text' },
} as const;
```

`TranslationKey` is auto-derived. Usage: `const { t } = useTranslation(); t('my.new_key')`. AI prompt content (review prompts, tool descriptions) lives in `src/lib/ai/prompts/*.ts`, not in `translations.ts`.

## Installation

### Prerequisites

- Node.js 20+ and npm
- `tmux` for the bridge helper used by `npm run dev` / `npm run start`
- Optional: Claude desktop/CLI OAuth session for Claude Agent SDK features
- Optional: Ollama with `nomic-embed-text` for the local memory embedding pipeline

### 1. Clone and install

```bash
git clone https://github.com/meiru-cam/priaxis.git
cd priaxis
npm run setup:local
```

`npm run setup:local` does three things:

1. Copies `.env.example` to `.env` if `.env` does not exist.
2. Generates a random bridge token and writes it to both `BRIDGE_TOKEN` and `VITE_BRIDGE_TOKEN`.
3. Runs `npm install`.

The bridge token is just a local shared secret between the browser app and the Node bridge. It prevents unrelated local processes from writing to your Priaxis state. It is not an account password and should not be committed.

If you want to create `.env` manually instead, run:

```bash
cp .env.example .env
TOKEN=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
perl -pi -e "s/replace-with-a-random-shared-token/$TOKEN/g" .env
npm install
```

After setup, `.env` should include matching token values:

```dotenv
BRIDGE_REQUIRE_TOKEN=true
BRIDGE_TOKEN=<your-generated-token>
VITE_BRIDGE_TOKEN=<your-generated-token>
```

AI features use `@anthropic-ai/claude-agent-sdk` through your local Claude OAuth session, so no Anthropic API key is required. `VITE_CLAUDE_MODEL=sonnet` is optional.

Obsidian is optional. Core app data lives in browser `localStorage`; the bridge writes local runtime files under `runs/`, which is gitignored. Set `OBSIDIAN_VAULT_PATH` only if you want vault search/sync and synthesis reports written to an Obsidian-compatible markdown vault.

### 2. Run the app

```bash
npm run dev
```

Then open `http://localhost:3001`.

`npm run dev` starts the bridge helper and Vite:

- `3001` — Priaxis app
- `3002` — local bridge for MCP, CLI, agents, forecasts, memory, and optional vault operations

If port `3001` is already in use, Vite exits instead of silently moving to another port.

### 3. Background commands

```bash
npm run start    # starts bridge helper + Vite on :3001
npm run stop
npm run restart
npm run status
```

For login auto-start / daemon mode, PM2 uses `ecosystem.config.cjs` and the LaunchAgent described in `docs/auto-start.md`; the always-on processes are `obsidian-bridge`, `priaxis-dev`, and local `ollama` for memory embeddings.

### 4. Verify

```bash
npm run check:fast    # lint + tests (~25s)
npm run check         # lint + tests + build
npm run lint
npm run build
```

## Documentation

- **Architecture:** `docs/ARCHITECTURE.md`
- **Engineering standards:** `docs/ENGINEERING_STANDARDS.md`
- **Event system & AI surfaces:** `docs/SYSTEM_EVENTS.md`
- **Progress propagation:** `docs/progress-propagation.md`
- **Practice sync (LLMs-from-scratch):** `docs/practice-sync.md`
- **Per-tab feature docs:** `docs/tabs/`
