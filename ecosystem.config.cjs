module.exports = {
  apps: [{
    name: "obsidian-bridge",
    script: "./scripts/bridge/mcp-bridge.js",
    // No file-watching: the bridge is an always-on service, and watch-triggered
    // reloads drop every open SSE/MCP connection (surfacing in the browser as
    // ERR_INCOMPLETE_CHUNKED_ENCODING on /sse and ERR_CONNECTION_REFUSED on the
    // /api polls). After editing bridge code, restart it manually:
    //   pm2 restart obsidian-bridge
    watch: false,
    autorestart: true,
    env: {
      NODE_ENV: "development",
      BRIDGE_PORT: 3002
    },
    error_file: "./logs/bridge-error.log",
    out_file: "./logs/bridge-out.log",
    merge_logs: true,
    time: true
  },
  {
    // Local embedding server (nomic-embed-text) for the Memory System. An
    // always-on service: the nightly memory-build-agent and the live
    // /api/game/memory/search route both embed via this. Without it, retrieval
    // silently degrades to recency-only. interpreter "none" runs the native
    // binary directly (not via node).
    name: "ollama",
    script: "/usr/local/bin/ollama",
    args: "serve",
    interpreter: "none",
    autorestart: true,
    watch: false,
    error_file: "./logs/ollama-error.log",
    out_file: "./logs/ollama-out.log",
    merge_logs: true,
    time: true
  },
  {
    name: "review-agent-daily",
    script: "npx",
    args: "tsx scripts/agents/review-agent.ts daily",
    cron_restart: "0 20 * * *",
    autorestart: false,
    watch: false,
    env: {
      NODE_ENV: "production"
    },
    error_file: "./logs/review-agent-error.log",
    out_file: "./logs/review-agent-out.log",
    merge_logs: true,
    time: true
  },
  {
    name: "review-agent-weekly",
    script: "npx",
    args: "tsx scripts/agents/review-agent.ts weekly",
    cron_restart: "0 21 * * 0",
    autorestart: false,
    watch: false,
    env: {
      NODE_ENV: "production"
    },
    error_file: "./logs/review-agent-error.log",
    out_file: "./logs/review-agent-out.log",
    merge_logs: true,
    time: true
  },
  {
    name: "memory-build-agent",
    script: "node",
    args: "scripts/memory/build-cases.js",
    cron_restart: "0 22 * * *",
    autorestart: false,
    watch: false,
    env: {
      NODE_ENV: "production"
    },
    error_file: "./logs/memory-build-error.log",
    out_file: "./logs/memory-build-out.log",
    merge_logs: true,
    time: true
  },
  {
    name: "forecast-board-agent",
    script: "npx",
    args: "tsx scripts/agents/forecast-board-agent.ts",
    cron_restart: "0 6 * * *",
    autorestart: false,
    watch: false,
    env: {
      NODE_ENV: "production"
    },
    error_file: "./logs/forecast-board-error.log",
    out_file: "./logs/forecast-board-out.log",
    merge_logs: true,
    time: true
  },
  {
    // Daily fetch of louisehay.com's affirmation, cached to runs/affirmations.jsonl.
    // 10:00 local is late enough that louisehay (US-hosted) has rotated to today's
    // quote for most timezones; getDaily is idempotent so re-runs in the same
    // UTC day are no-ops.
    name: "affirmation-fetcher",
    script: "node",
    args: "scripts/agents/fetch-affirmation.js",
    cron_restart: "0 10 * * *",
    autorestart: false,
    watch: false,
    env: {
      NODE_ENV: "production"
    },
    error_file: "./logs/affirmation-fetcher-error.log",
    out_file: "./logs/affirmation-fetcher-out.log",
    merge_logs: true,
    time: true
  },
  {
    name: "priaxis-frontend",
    script: "npm",
    args: "run preview -- --host 0.0.0.0 --port 3001",
    env: {
      NODE_ENV: "production",
    },
    error_file: "./logs/frontend-error.log",
    out_file: "./logs/frontend-out.log",
    merge_logs: true,
    time: true
  },
  {
    // Dev server with HMR. Runs Vite directly — does NOT use `npm run dev`,
    // because that script also tries to spawn the bridge in tmux and would
    // race with the pm2-managed obsidian-bridge.
    name: "priaxis-dev",
    script: "npx",
    args: "vite --port 3001",
    autorestart: true,
    env: {
      NODE_ENV: "development",
    },
    error_file: "./logs/dev-error.log",
    out_file: "./logs/dev-out.log",
    merge_logs: true,
    time: true
  }]
}
