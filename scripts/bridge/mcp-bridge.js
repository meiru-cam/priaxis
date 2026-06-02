/**
 * MCP Bridge Server
 * 
 * Acts as a middleman between the Web App (SSE/HTTP) and Local MCP Servers (Stdio).
 * 
 * Usage: node scripts/bridge/mcp-bridge.js
 */

import express from 'express';
import cors from 'cors';
import { exec } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join, resolve } from 'path';
import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'fs';
import { readdir, readFile, writeFile, mkdir, unlink, stat, lstat, realpath, appendFile } from 'fs/promises';
import { homedir } from 'os';
import dotenv from 'dotenv';
import util from 'util';
import { scheduleDashboardWrite } from '../vault/priaxis-dashboard.js';
import { getDaily as getDailyAffirmation, readLog as readAffirmationLog, localDateKey as affirmationLocalDateKey } from '../persistence/affirmation-store.js';
import { flushFromBridgeState, sweepOldFiles } from '../persistence/event-export.js';
import { handleTelemetry, makeRecentIdSet } from './telemetry-handler.js';
import { serverEmit } from './server-emit.js';
import { captureClaudeRun } from '../ai/claude-capture.js';
import { applyMutation, bumpSyncMeta, makeTombstone } from './mutation-core.js';
import { buildVerdict, appendVerdict } from '../ai/verdict-log.js';
import { embed as memoryEmbed } from '../memory/embed.js';
import { rankCases } from '../memory/search-core.js';
import { loadIndexCached } from '../memory/index-store.js';
import { synthesizePatterns } from '../kg/synthesize.js';

const execPromise = util.promisify(exec);

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
// __dirname is scripts/bridge — repo root is two levels up. (Was '..' before the
// May-2026 move into scripts/bridge/, which silently redirected all runtime data
// to scripts/runs/ inside the watched source tree and caused a pm2 reload loop.)
const PROJECT_ROOT = resolve(__dirname, '..', '..');

// ---- Disk persistence for in-memory state ----
const SNAPSHOT_DIR = join(PROJECT_ROOT, 'runs', 'bridge-snapshots');
const SNAPSHOT_FILE = join(SNAPSHOT_DIR, 'state-snapshot.json');
const EVENTS_DIR = join(PROJECT_ROOT, 'runs', 'events');
const LLM_CALLS_DIR = join(PROJECT_ROOT, 'runs', 'llm-calls');
const VERDICTS_DIR = join(PROJECT_ROOT, 'runs', 'verdicts');
const CASES_DIR = join(PROJECT_ROOT, 'runs', 'cases');
const CASES_INDEX = join(CASES_DIR, 'index.jsonl');
const AFFIRMATION_LOG = join(PROJECT_ROOT, 'runs', 'affirmations.jsonl');
const FORECAST_BOARD_FILE = join(PROJECT_ROOT, 'runs', 'forecasts', 'board.json');
const LOUISE_HAY_URL = 'https://www.louisehay.com/affirmations/';
const EVENT_SWEEP_INTERVAL_MS = 24 * 60 * 60 * 1000; // 24h

let _persistTimer = null;
function debouncedPersist() {
    if (_persistTimer) clearTimeout(_persistTimer);
    _persistTimer = setTimeout(persistState, 2000);
}

// Event export: per-source dedupe is done inside flushFromBridgeState
// against today's JSONL, so calling it on every state push is cheap
// (only NEW events get written). Wrapped in a try/catch so a flush
// failure never breaks the state push.
function flushEventsSafe() {
    try {
        flushFromBridgeState(EVENTS_DIR, { gameState, lastAppState });
    } catch (err) {
        console.error('[EVENTS] flush failed:', err.message);
    }
}

function sweepEventsSafe() {
    try {
        const { removed } = sweepOldFiles(EVENTS_DIR);
        if (removed > 0) console.log(`[EVENTS] retention sweep removed ${removed} file(s)`);
    } catch (err) {
        console.error('[EVENTS] sweep failed:', err.message);
    }
}

function persistState() {
    try {
        mkdirSync(SNAPSHOT_DIR, { recursive: true });
        const tmpFile = SNAPSHOT_FILE + '.tmp';
        writeFileSync(tmpFile, JSON.stringify({
            gameState,
            gameStateVersion,
            kgState,
            kgStateVersion,
            pendingEpochProposal,
            pendingRewardProposals,
            syncMeta,
            tombstones,
            reviewDrafts,
        }));
        renameSync(tmpFile, SNAPSHOT_FILE);
    } catch (err) {
        console.error('[SNAPSHOT] Failed to write state snapshot:', err.message);
    }
}

function readForecastBoard() {
    const raw = readFileSync(FORECAST_BOARD_FILE, 'utf8');
    return JSON.parse(raw);
}

function writeForecastBoard(board) {
    mkdirSync(dirname(FORECAST_BOARD_FILE), { recursive: true });
    const tmpFile = FORECAST_BOARD_FILE + '.tmp';
    writeFileSync(tmpFile, JSON.stringify(board, null, 2), 'utf8');
    renameSync(tmpFile, FORECAST_BOARD_FILE);
}

function loadSnapshot() {
    try {
        const raw = readFileSync(SNAPSHOT_FILE, 'utf8');
        const snap = JSON.parse(raw);
        console.log('[SNAPSHOT] Restoring state from disk snapshot');
        return snap;
    } catch {
        return null;
    }
}

// Flush pending snapshot on process exit
for (const sig of ['SIGTERM', 'SIGINT']) {
    process.on(sig, () => { persistState(); process.exit(0); });
}

// Load environment variables
// Test affordance: BRIDGE_ENV_PATH lets a test harness point at a non-default
// .env (e.g. .env.test on a different port) without touching the real one.
// Defaults to .env in the project root.
dotenv.config({ path: process.env.BRIDGE_ENV_PATH || undefined, override: true });

const app = express();
const PORT = process.env.BRIDGE_PORT || 3002;
const HOST = process.env.BRIDGE_HOST || '127.0.0.1';
const JSON_BODY_LIMIT = process.env.BRIDGE_JSON_LIMIT || '10mb';
const BRIDGE_TOKEN = process.env.BRIDGE_TOKEN || '';
const REQUIRE_BRIDGE_TOKEN = process.env.BRIDGE_REQUIRE_TOKEN !== 'false';
const NODE_ENV = process.env.NODE_ENV || 'development';
const IS_PRODUCTION = NODE_ENV === 'production';
const ALLOWED_ORIGINS = (process.env.BRIDGE_ALLOWED_ORIGINS || 'http://localhost:5173')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

if (REQUIRE_BRIDGE_TOKEN && !BRIDGE_TOKEN) {
    console.error('[BRIDGE ERROR] BRIDGE_TOKEN is required. Refusing to start insecure bridge.');
    process.exit(1);
}
if (IS_PRODUCTION && !REQUIRE_BRIDGE_TOKEN) {
    console.error('[BRIDGE ERROR] BRIDGE_REQUIRE_TOKEN cannot be false in production.');
    process.exit(1);
}
if (!REQUIRE_BRIDGE_TOKEN && !BRIDGE_TOKEN) {
    console.warn('[BRIDGE WARN] BRIDGE_TOKEN is empty. Running in local insecure mode.');
}

app.use(cors({
    origin(origin, callback) {
        const isLocalhostOrigin = typeof origin === 'string' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
        if (!origin || ALLOWED_ORIGINS.includes(origin) || isLocalhostOrigin) {
            return callback(null, true);
        }
        // Reject CORS without throwing server error (avoid 500 on EventSource).
        return callback(null, false);
    },
    credentials: false,
}));
app.use(express.json({ limit: JSON_BODY_LIMIT }));

// Vault path from environment
const VAULT_PATH = process.env.OBSIDIAN_VAULT_PATH;

let sseClients = [];
let nextClientId = 1;

function isLoopbackAddress(rawAddress) {
    if (typeof rawAddress !== 'string') return false;
    const address = rawAddress.trim();
    return (
        address === '::1' ||
        address === '127.0.0.1' ||
        address.startsWith('127.') ||
        address.startsWith('::ffff:127.')
    );
}

function isAuthorized(req) {
    if (!REQUIRE_BRIDGE_TOKEN) {
        const remoteAddress = req.socket?.remoteAddress || '';
        return isLoopbackAddress(remoteAddress);
    }
    const headerToken = req.headers['x-bridge-token'];
    const queryToken = req.query?.token;
    return headerToken === BRIDGE_TOKEN || queryToken === BRIDGE_TOKEN;
}

function isPlainObject(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// =====================================================================
// Obsidian Vault — direct filesystem access
//
// Replaces the old obsidian-mcp subprocess. The vault is a plain folder
// of markdown files, so we read/write it directly from the bridge.
// For link-preserving operations (move/rename, frontmatter CRUD) we
// shell out to the user's installed `obsidian-cli` binary.
// =====================================================================

// Folders never surfaced to the AI tools (matches /lint skill's exclude list)
const VAULT_EXCLUDE_DIRS = new Set([
    '.obsidian', '.trash', '.claude', '.git',
    'Excalidraw', 'mismatch_agent', 'node_modules',
]);

function isExcludedDir(name) {
    return name.startsWith('.') || VAULT_EXCLUDE_DIRS.has(name);
}

async function runObsidianCli(args) {
    return new Promise((resolvePromise) => {
        exec(
            `obsidian-cli ${args.map((a) => `'${String(a).replace(/'/g, "'\\''")}'`).join(' ')}`,
            { cwd: VAULT_PATH, timeout: 15000 },
            (err, stdout, stderr) => {
                if (err) {
                    resolvePromise({
                        ok: false,
                        error: stderr?.trim() || err.message,
                        stdout: stdout?.trim() || '',
                    });
                    return;
                }
                resolvePromise({ ok: true, stdout: stdout?.trim() || '', stderr: stderr?.trim() || '' });
            },
        );
    });
}

function resolveVaultPath(relPath) {
    if (!VAULT_PATH) throw new Error('OBSIDIAN_VAULT_PATH is not set');
    if (typeof relPath !== 'string' || !relPath.trim()) {
        throw new Error('path is required');
    }
    const vaultAbs = resolve(VAULT_PATH);
    const cleaned = relPath.replace(/^\/+/, '');
    const abs = resolve(vaultAbs, cleaned);
    if (abs !== vaultAbs && !abs.startsWith(vaultAbs + '/')) {
        throw new Error(`Path escapes vault: ${relPath}`);
    }
    return abs;
}

const SYMLINK_MAX_DEPTH = 6;

/**
 * Walk all .md files under `dir`, following symlinked directories safely.
 *
 * `readdir(..., { withFileTypes: true })` populates Dirents from `lstat`,
 * so a symlink pointing at a directory has `isDirectory() === false` and
 * `isSymbolicLink() === true`. The old behavior missed symlinked vaults
 * like `LLM-Practice-Flashcards → ~/O_Documents/Projects/.../flashcards`.
 * We now stat symlink targets explicitly and recurse into directory
 * targets, tracking visited realpaths to prevent cycles.
 */
async function walkMarkdownFiles(dir, vaultAbs, visited = new Set(), depth = 0) {
    const results = [];
    if (depth > SYMLINK_MAX_DEPTH) return results;

    let entries;
    try {
        entries = await readdir(dir, { withFileTypes: true });
    } catch {
        return results;
    }

    for (const entry of entries) {
        const full = join(dir, entry.name);

        if (entry.isDirectory()) {
            if (isExcludedDir(entry.name)) continue;
            results.push(...(await walkMarkdownFiles(full, vaultAbs, visited, depth + 1)));
            continue;
        }

        if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
            results.push(full.slice(vaultAbs.length + 1));
            continue;
        }

        if (entry.isSymbolicLink()) {
            if (isExcludedDir(entry.name)) continue;
            let targetStat;
            let realTarget;
            try {
                realTarget = await realpath(full);
                targetStat = await stat(realTarget);
            } catch {
                continue; // dangling symlink
            }
            if (visited.has(realTarget)) continue;
            if (targetStat.isDirectory()) {
                visited.add(realTarget);
                // Recurse using the symlink's in-vault path so results stay
                // relative to the vault root (not the target's real location).
                results.push(...(await walkMarkdownFiles(full, vaultAbs, visited, depth + 1)));
            } else if (targetStat.isFile() && entry.name.toLowerCase().endsWith('.md')) {
                results.push(full.slice(vaultAbs.length + 1));
            }
        }
    }
    return results;
}

/**
 * Broadcast message to SSE clients
 */
function broadcastSse(message) {
    sseClients.forEach(client => {
        try {
            client.res.write(`data: ${JSON.stringify(message)}\n\n`);
        } catch (e) {
            console.error(`[BRIDGE ERROR] Failed to send to client ${client.id}:`, e);
            // Optionally remove client here, but let the 'close' handler do it
        }
    });
}

/**
 * SSE Endpoint - Client connects here to receive events
 */
app.get('/sse', (req, res) => {
    if (!isAuthorized(req)) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    const headers = {
        'Content-Type': 'text/event-stream',
        'Connection': 'keep-alive',
        'Cache-Control': 'no-cache'
    };
    res.writeHead(200, headers);
    // SSE is a long-lived response; disable the socket inactivity timeout so
    // nothing tears it down during idle periods (which surfaces in the browser
    // as ERR_INCOMPLETE_CHUNKED_ENCODING and forces an EventSource reconnect).
    res.socket?.setTimeout(0);

    const clientId = nextClientId++;
    const newClient = {
        id: clientId,
        res
    };
    sseClients.push(newClient);

    console.log(`SSE Client connected: ${clientId}`);

    // Send initial connected message
    res.write(`data: ${JSON.stringify({ type: 'connected', clientId })}\n\n`);

    // Heartbeat: a comment line every 25s keeps the connection alive through
    // idle stretches and any intermediary timeout. EventSource ignores `:` lines.
    const heartbeat = setInterval(() => {
        res.write(': keep-alive\n\n');
    }, 25000);

    // Remove client on close
    req.on('close', () => {
        clearInterval(heartbeat);
        console.log(`SSE Client disconnected: ${clientId}`);
        sseClients = sseClients.filter(c => c.id !== clientId);
    });
});

// =====================================================================
// Obsidian vault REST endpoints
// =====================================================================

/**
 * POST /obsidian/search
 * Body: { query: string, limit?: number }
 * Returns: { matches: [{ path, snippet, score, matchedTokens }], total }
 *
 * Scoring: the query is tokenized on whitespace. Each token independently
 * contributes to a file's score based on where it matches (filename > path >
 * content). A file is included if ANY token matches it. This means queries
 * like "active projects areas" will find notes mentioning any of those terms.
 */
app.post('/obsidian/search', async (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    if (!VAULT_PATH) return res.status(503).json({ error: 'OBSIDIAN_VAULT_PATH is not set' });

    const { query, limit = 20 } = req.body || {};
    if (typeof query !== 'string' || !query.trim()) {
        return res.status(400).json({ error: 'query must be a non-empty string' });
    }

    try {
        const vaultAbs = resolve(VAULT_PATH);
        const relPaths = await walkMarkdownFiles(vaultAbs, vaultAbs);

        const rawQuery = query.trim().toLowerCase();
        // Tokenize: split on whitespace + punctuation, drop very short tokens.
        const tokens = Array.from(
            new Set(
                rawQuery
                    .split(/[\s,.;:!?()\[\]{}"']+/)
                    .map((t) => t.trim())
                    .filter((t) => t.length >= 2),
            ),
        );
        // Keep the full phrase too — exact matches should rank highest.
        const searchTerms = tokens.length > 0 ? [rawQuery, ...tokens] : [rawQuery];

        const matches = [];
        for (const rel of relPaths) {
            const relLower = rel.toLowerCase();
            const base = (rel.split('/').pop() || '').toLowerCase();
            const baseNoExt = base.replace(/\.md$/, '');

            let score = 0;
            const matchedTokens = new Set();
            let contentCache = null;

            for (const term of searchTerms) {
                const isPhrase = term === rawQuery && tokens.length > 1;
                const weightMul = isPhrase ? 2 : 1; // phrase match counts double

                // Filename scoring
                if (base === `${term}.md` || baseNoExt === term) {
                    score += 100 * weightMul;
                    matchedTokens.add(term);
                    continue;
                }
                if (base.includes(term)) {
                    score += 40 * weightMul;
                    matchedTokens.add(term);
                }
                // Path scoring (folder names)
                if (!matchedTokens.has(term) && relLower.includes(term)) {
                    score += 15 * weightMul;
                    matchedTokens.add(term);
                }
                // Content scoring — read lazily, once per file
                if (!matchedTokens.has(term) || isPhrase) {
                    if (contentCache === null) {
                        try {
                            contentCache = (await readFile(join(vaultAbs, rel), 'utf8')).toLowerCase();
                        } catch {
                            contentCache = '';
                        }
                    }
                    if (contentCache.includes(term)) {
                        score += 10 * weightMul;
                        matchedTokens.add(term);
                    }
                }
            }

            if (score === 0) continue;

            // Build a snippet from the first token that matches in content
            let snippet = '';
            if (contentCache === null) {
                try {
                    contentCache = (await readFile(join(vaultAbs, rel), 'utf8')).toLowerCase();
                } catch {
                    contentCache = '';
                }
            }
            if (contentCache) {
                // Re-read the raw content (not lowercased) for snippet display
                let rawContent = '';
                try {
                    rawContent = await readFile(join(vaultAbs, rel), 'utf8');
                } catch { /* ignore */ }
                for (const term of searchTerms) {
                    const idx = contentCache.indexOf(term);
                    if (idx >= 0 && rawContent) {
                        const start = Math.max(0, idx - 60);
                        const end = Math.min(rawContent.length, idx + term.length + 60);
                        snippet =
                            (start > 0 ? '...' : '') +
                            rawContent.slice(start, end).replace(/\s+/g, ' ').trim() +
                            (end < rawContent.length ? '...' : '');
                        break;
                    }
                }
            }

            matches.push({
                path: rel,
                snippet,
                score,
                matchedTokens: Array.from(matchedTokens),
            });
        }

        matches.sort((a, b) => b.score - a.score);
        const capped = matches.slice(0, Math.max(1, Math.min(100, Number(limit) || 20)));
        res.json({ matches: capped, total: matches.length, tokens });
    } catch (err) {
        console.error('[OBSIDIAN SEARCH]', err);
        res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
    }
});

/**
 * GET /obsidian/note?path=folder/note.md
 * Returns: { path, content }
 */
app.get('/obsidian/note', async (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    if (!VAULT_PATH) return res.status(503).json({ error: 'OBSIDIAN_VAULT_PATH is not set' });

    try {
        const rel = typeof req.query.path === 'string' ? req.query.path : '';
        if (!rel) return res.status(400).json({ error: 'path query param required' });
        // Only auto-append .md when the path has NO extension at all.
        // Paths that already carry an extension (.json, .yml, etc.) are taken as-is
        // so the endpoint can serve any vault file the agents drop into Priaxis/.
        const lastSeg = rel.split('/').pop() || '';
        const hasExt = /\.[^/.]+$/.test(lastSeg);
        const withExt = hasExt ? rel : `${rel}.md`;
        const abs = resolveVaultPath(withExt);
        const content = await readFile(abs, 'utf8');
        res.json({ path: withExt, content });
    } catch (err) {
        if (err && err.code === 'ENOENT') {
            return res.status(404).json({ error: 'Note not found' });
        }
        res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
});

/**
 * POST /obsidian/note
 * Body: { path: string, content: string }
 * Creates a new note (parent dirs created as needed). Fails if already exists.
 */
app.post('/obsidian/note', async (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    if (!VAULT_PATH) return res.status(503).json({ error: 'OBSIDIAN_VAULT_PATH is not set' });

    try {
        const { path: rel, content } = req.body || {};
        if (typeof rel !== 'string' || !rel.trim()) {
            return res.status(400).json({ error: 'path is required' });
        }
        if (typeof content !== 'string') {
            return res.status(400).json({ error: 'content must be a string' });
        }
        const withMd = rel.toLowerCase().endsWith('.md') ? rel : `${rel}.md`;
        const abs = resolveVaultPath(withMd);

        try {
            await stat(abs);
            return res.status(409).json({ error: 'Note already exists' });
        } catch {
            // Expected: file doesn't exist yet
        }

        await mkdir(dirname(abs), { recursive: true });
        await writeFile(abs, content, 'utf8');
        res.json({ path: withMd, created: true });
    } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
});

/**
 * PUT /obsidian/note
 * Body: { path: string, content: string }
 * Overwrites an existing note. Fails if the note doesn't exist.
 */
app.put('/obsidian/note', async (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    if (!VAULT_PATH) return res.status(503).json({ error: 'OBSIDIAN_VAULT_PATH is not set' });

    try {
        const { path: rel, content } = req.body || {};
        if (typeof rel !== 'string' || !rel.trim()) {
            return res.status(400).json({ error: 'path is required' });
        }
        if (typeof content !== 'string') {
            return res.status(400).json({ error: 'content must be a string' });
        }
        const withMd = rel.toLowerCase().endsWith('.md') ? rel : `${rel}.md`;
        const abs = resolveVaultPath(withMd);

        await stat(abs); // throws if missing
        await writeFile(abs, content, 'utf8');
        res.json({ path: withMd, updated: true });
    } catch (err) {
        if (err && err.code === 'ENOENT') {
            return res.status(404).json({ error: 'Note not found' });
        }
        res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
});

/**
 * POST /obsidian/list
 * Body: { path?: string }  (defaults to vault root)
 * Returns: { path, entries: [{ name, type: 'file'|'dir', path }] }
 * Applies the lint exclude list so junk folders never surface.
 */
app.post('/obsidian/list', async (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    if (!VAULT_PATH) return res.status(503).json({ error: 'OBSIDIAN_VAULT_PATH is not set' });

    try {
        const rel = typeof req.body?.path === 'string' ? req.body.path : '';
        const abs = rel ? resolveVaultPath(rel) : resolve(VAULT_PATH);
        const entries = await readdir(abs, { withFileTypes: true });
        const results = [];
        for (const entry of entries) {
            const entryRelPath = rel ? `${rel.replace(/\/$/, '')}/${entry.name}` : entry.name;

            if (entry.isDirectory()) {
                if (isExcludedDir(entry.name)) continue;
                results.push({ name: entry.name, type: 'dir', path: entryRelPath });
                continue;
            }

            if (entry.isFile()) {
                if (entry.name.startsWith('.')) continue;
                results.push({ name: entry.name, type: 'file', path: entryRelPath });
                continue;
            }

            if (entry.isSymbolicLink()) {
                if (isExcludedDir(entry.name)) continue;
                // Resolve the symlink to decide whether it's a dir-link or file-link
                try {
                    const targetStat = await stat(join(abs, entry.name));
                    const type = targetStat.isDirectory() ? 'symlink-dir' : 'symlink-file';
                    results.push({ name: entry.name, type, path: entryRelPath });
                } catch {
                    // Dangling symlink — surface it so the user knows
                    results.push({ name: entry.name, type: 'symlink-broken', path: entryRelPath });
                }
            }
        }
        results.sort((a, b) => {
            const aDirLike = a.type === 'dir' || a.type === 'symlink-dir';
            const bDirLike = b.type === 'dir' || b.type === 'symlink-dir';
            if (aDirLike !== bDirLike) return aDirLike ? -1 : 1;
            return a.name.localeCompare(b.name);
        });
        res.json({ path: rel || '/', entries: results });
    } catch (err) {
        if (err && err.code === 'ENOENT') {
            return res.status(404).json({ error: 'Folder not found' });
        }
        res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
});

/**
 * POST /obsidian/move
 * Body: { from: string, to: string }
 * Moves or renames a note via `obsidian-cli move`, updating all wikilinks.
 */
app.post('/obsidian/move', async (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    if (!VAULT_PATH) return res.status(503).json({ error: 'OBSIDIAN_VAULT_PATH is not set' });

    try {
        const { from, to } = req.body || {};
        if (typeof from !== 'string' || !from.trim()) {
            return res.status(400).json({ error: 'from is required' });
        }
        if (typeof to !== 'string' || !to.trim()) {
            return res.status(400).json({ error: 'to is required' });
        }
        // Validate both paths stay inside the vault
        resolveVaultPath(from.toLowerCase().endsWith('.md') ? from : `${from}.md`);
        resolveVaultPath(to.toLowerCase().endsWith('.md') ? to : `${to}.md`);

        const result = await runObsidianCli(['move', from, to]);
        if (!result.ok) {
            return res.status(400).json({ error: result.error, cliOutput: result.stdout });
        }
        res.json({ from, to, moved: true, cliOutput: result.stdout });
    } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
});

/**
 * GET /obsidian/frontmatter?path=folder/note.md
 * Returns: { path, frontmatter: { key: value } }
 */
app.get('/obsidian/frontmatter', async (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    if (!VAULT_PATH) return res.status(503).json({ error: 'OBSIDIAN_VAULT_PATH is not set' });

    try {
        const rel = typeof req.query.path === 'string' ? req.query.path : '';
        if (!rel) return res.status(400).json({ error: 'path query param required' });
        // obsidian-cli expects the note name without .md extension but accepts paths
        const noteArg = rel.replace(/\.md$/i, '');
        resolveVaultPath(`${noteArg}.md`); // path-escape check

        const result = await runObsidianCli(['frontmatter', noteArg, '--print']);
        if (!result.ok) {
            return res.status(400).json({ error: result.error });
        }
        // Parse `key: value` lines into an object
        const fm = {};
        for (const line of result.stdout.split('\n')) {
            const match = line.match(/^([A-Za-z0-9_\-]+):\s*(.*)$/);
            if (match) {
                const [, key, rawValue] = match;
                const value = rawValue.trim();
                fm[key] = value === 'null' || value === '' ? null : value;
            }
        }
        res.json({ path: rel, frontmatter: fm, raw: result.stdout });
    } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
});

/**
 * POST /obsidian/frontmatter
 * Body: { path, action: 'set'|'delete', key, value? }
 */
app.post('/obsidian/frontmatter', async (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    if (!VAULT_PATH) return res.status(503).json({ error: 'OBSIDIAN_VAULT_PATH is not set' });

    try {
        const { path: rel, action, key, value } = req.body || {};
        if (typeof rel !== 'string' || !rel.trim()) {
            return res.status(400).json({ error: 'path is required' });
        }
        if (action !== 'set' && action !== 'delete') {
            return res.status(400).json({ error: "action must be 'set' or 'delete'" });
        }
        if (typeof key !== 'string' || !key.trim()) {
            return res.status(400).json({ error: 'key is required' });
        }
        const noteArg = rel.replace(/\.md$/i, '');
        resolveVaultPath(`${noteArg}.md`);

        let cliArgs;
        if (action === 'set') {
            if (typeof value !== 'string') {
                return res.status(400).json({ error: "value (string) is required for action 'set'" });
            }
            cliArgs = ['frontmatter', noteArg, '--edit', '--key', key, '--value', value];
        } else {
            cliArgs = ['frontmatter', noteArg, '--delete', '--key', key];
        }

        const result = await runObsidianCli(cliArgs);
        if (!result.ok) {
            return res.status(400).json({ error: result.error });
        }
        res.json({ path: rel, action, key, ...(action === 'set' ? { value } : {}), cliOutput: result.stdout });
    } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
});

/**
 * POST /obsidian/log/append
 * Body: { entry: string, category?: string }
 * Appends a dated entry to 00-Log.md. Safe (append-only).
 */
app.post('/obsidian/log/append', async (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    if (!VAULT_PATH) return res.status(503).json({ error: 'OBSIDIAN_VAULT_PATH is not set' });

    try {
        const { entry, category } = req.body || {};
        if (typeof entry !== 'string' || !entry.trim()) {
            return res.status(400).json({ error: 'entry is required' });
        }
        const logPath = resolveVaultPath('00-Log.md');
        const today = new Date().toISOString().slice(0, 10);
        const tag = category ? ` ${category}` : '';
        const line = `## [${today}]${tag} | ${entry.trim()}\n`;
        await appendFile(logPath, line, 'utf8');
        res.json({ appended: true, line });
    } catch (err) {
        if (err && err.code === 'ENOENT') {
            return res.status(404).json({ error: '00-Log.md not found in vault' });
        }
        res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
});

/**
 * System Intervention Endpoint
 * Triggers macOS native dialogs to interrupt the user 
 */
app.post('/system/intervene', async (req, res) => {
    if (!isAuthorized(req)) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    const { message, title, buttonText } = req.body || {};

    if (!message) {
        return res.status(400).json({ error: 'Message is required for intervention' });
    }

    const safeMessage = message.replace(/"/g, '\\"');
    const safeTitle = (title || 'Priaxis AI').replace(/"/g, '\\"');
    const safeBtn = (buttonText || 'OK').replace(/"/g, '\\"');

    // AppleScript command to display a dialog box front and center
    const script = `osascript -e 'tell app "System Events" to display dialog "${safeMessage}" with title "${safeTitle}" buttons {"${safeBtn}"} default button 1 with icon caution'`;

    try {
        await execPromise(script);
        return res.json({ status: 'ok', delivered: true });
    } catch (error) {
        console.error('[BRIDGE ERROR] Failed to send system intervention:', error);
        return res.status(500).json({ error: 'Failed to display system dialog' });
    }
});

// ==================== Claude Agent SDK ====================
// The only AI proxy endpoint is POST /ai/claude/query below — it's a
// strict superset of the removed /ai/claude/chat, /ai/openai/chat, and
// /ai/gemini/generate routes. See @anthropic-ai/claude-agent-sdk.

// ==================== Claude Agent SDK (v2 — uses @anthropic-ai/claude-agent-sdk) ====================

/**
 * POST /ai/claude/query
 *
 * Programmatic access to Claude via the Claude Agent SDK.
 * Uses the user's existing Claude subscription (OAuth / API key).
 *
 * Request body:
 *   {
 *     messages: [{ role: 'user' | 'assistant', content: string }],
 *     systemPrompt?: string,
 *     model?: string,           // e.g. 'sonnet', 'opus', 'haiku', or full model ID
 *     tools?: string[] | false, // tool names to allow, or false to disable all tools
 *     allowedTools?: string[],  // tools that auto-execute without permission prompts
 *     maxTurns?: number,        // limit agentic turns (default: 1 for simple Q&A)
 *     cwd?: string,             // working directory for the session
 *   }
 *
 * Response:
 *   {
 *     text: string,
 *     toolCalls: [{ name: string, args: object }],
 *     costUsd?: number,
 *     durationMs: number,
 *     sessionId?: string,
 *   }
 */
app.post('/ai/claude/query', async (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });

    const { messages, systemPrompt, model, tools, allowedTools, maxTurns, cwd, agent } = req.body || {};

    // Validate messages array
    if (!Array.isArray(messages) || messages.length === 0) {
        return res.status(400).json({ error: 'messages is required and must be a non-empty array' });
    }

    // Build prompt from messages — the SDK `query()` takes a single prompt string
    // We concatenate the conversation into a prompt, with the last user message as primary
    const lastUserMsg = [...messages].reverse().find(m => m.role === 'user');
    if (!lastUserMsg) {
        return res.status(400).json({ error: 'messages must contain at least one user message' });
    }

    // If there's conversation history beyond the last user message, prepend it as context
    let prompt = '';
    if (messages.length > 1) {
        const history = messages.slice(0, -1);
        const historyText = history
            .map(m => `${m.role === 'user' ? 'Human' : 'Assistant'}: ${m.content}`)
            .join('\n\n');
        prompt = `<conversation_history>\n${historyText}\n</conversation_history>\n\n${lastUserMsg.content}`;
    } else {
        prompt = lastUserMsg.content;
    }

    const start = Date.now();

    try {
        const { query } = await import('@anthropic-ai/claude-agent-sdk');

        // Build SDK options
        const options = {
            // Disable session persistence for API-style queries
            persistSession: false,
            maxTurns: maxTurns ?? 10,
            ...(model && { model }),
            ...(systemPrompt && { systemPrompt }),
            ...(allowedTools && { allowedTools }),
            ...(cwd && { cwd }),
        };

        // Handle tool restrictions — default to no tools for simple Q&A
        if (Array.isArray(tools) && tools.length > 0) {
            options.tools = tools;
        } else {
            // Disable all tools unless explicitly provided
            options.tools = [];
        }

        // Collect all messages from the SDK stream
        const sdkMessages = [];
        const abortController = new AbortController();
        options.abortController = abortController;

        // Set a 5 minute timeout for the query
        const timeout = setTimeout(() => {
            abortController.abort();
        }, 5 * 60 * 1000);

        try {
            for await (const message of query({ prompt, options })) {
                sdkMessages.push(message);
            }
        } finally {
            clearTimeout(timeout);
        }

        // Extract text from assistant messages
        const assistantMessages = sdkMessages.filter(m => m.type === 'assistant');
        let text = '';
        const toolCalls = [];

        for (const am of assistantMessages) {
            if (am.message?.content) {
                for (const block of am.message.content) {
                    if (block.type === 'text') {
                        text += block.text;
                    } else if (block.type === 'tool_use') {
                        toolCalls.push({
                            name: block.name,
                            args: block.input || {},
                        });
                    }
                }
            }
        }

        // Extract result metadata if available
        const resultMsg = sdkMessages.find(m => m.type === 'result');
        const costUsd = resultMsg?.total_cost_usd;
        const sessionId = resultMsg?.session_id;

        // If the result message has a `result` string and text is empty, use that
        if (!text && resultMsg?.subtype === 'success' && resultMsg.result) {
            text = resultMsg.result;
        }

        const durationMs = Date.now() - start;

        // Capture the run to runs/llm-calls/ (parity with the DeepSeek lane).
        const { traceId } = captureClaudeRun({
            agent: typeof agent === 'string' && agent ? agent : 'claude-query',
            model: model || 'claude',
            input: { ...(systemPrompt ? { systemPrompt } : {}), messages },
            sdkMessages,
            durationMs,
            callsDir: LLM_CALLS_DIR,
        });

        console.log(`[CLAUDE QUERY] OK — ${durationMs}ms, ${text.length} chars, ${toolCalls.length} tool calls (trace ${traceId})`);

        res.json({ text, toolCalls, traceId, costUsd, durationMs, sessionId });
    } catch (err) {
        const durationMs = Date.now() - start;
        const errMessage = err instanceof Error ? err.message : String(err);
        console.error(`[CLAUDE QUERY] Error after ${durationMs}ms:`, errMessage);

        // Distinguish between SDK import failure and query failure
        if (errMessage.includes('Cannot find module') || errMessage.includes('Cannot find package')) {
            res.status(500).json({
                error: 'Claude Agent SDK not available. Install @anthropic-ai/claude-agent-sdk.',
                details: errMessage,
            });
        } else if (errMessage.includes('abort') || errMessage.includes('AbortError')) {
            res.status(504).json({ error: 'Claude query timed out', durationMs });
        } else {
            res.status(500).json({ error: errMessage, durationMs });
        }
    }
});

// ==================== DeepSeek agent loop (Foundation B) ====================
/**
 * POST /ai/deepseek/query
 * Body: { messages, systemPrompt?, model?, maxTurns?, agent? }
 * Runs the hand-rolled DeepSeek loop (no HTTP-exposed tools in B) and captures
 * the run to runs/llm-calls. Returns { text, toolCalls, traceId, usage, durationMs }.
 */
app.post('/ai/deepseek/query', async (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const { messages, systemPrompt, model, maxTurns, agent } = req.body || {};
    if (!Array.isArray(messages) || messages.length === 0) {
        return res.status(400).json({ error: 'messages is required and must be a non-empty array' });
    }
    try {
        const { runAgent } = await import('../ai/agent-loop.js');
        const out = await runAgent({
            agent: agent || 'bridge:deepseek-query',
            systemPrompt,
            messages,
            model,
            ...(typeof maxTurns === 'number' ? { maxTurns } : {}),
        });
        res.json({ text: out.text, toolCalls: out.toolCalls, traceId: out.traceId, usage: out.usage, durationMs: out.durationMs });
    } catch (err) {
        const errMessage = err instanceof Error ? err.message : String(err);
        console.error('[DEEPSEEK QUERY] Error:', errMessage);
        res.status(500).json({ error: errMessage });
    }
});

// ==================== Quest skill classifier (2026-05-10) ====================

const SKILL_CLASSIFIER_SYSTEM = `You classify which 1–3 real-world skills a quest builds.
Skill names are short noun phrases (1–3 words), grounded in observable real-world capacities.
Never use RPG archetypes ("Magician"), generic words ("Productivity", "Discipline"), or category labels.
Prefer reusing names from existingSkills when the new quest is conceptually similar.
If the registry is at the 12-skill cap (capRemaining = 0) and a new skill is genuinely needed,
return a mergeProposal naming the closest existing skill and the new candidate.

Respond ONLY with strict JSON matching this schema:
{
  "skills": ["string", ...],
  "mergeProposal"?: { "newCandidate": "string", "similarTo": "string" }
}
No prose, no markdown, no code fences. Just the JSON object.`;

app.post('/classify-quest-skills', async (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });

    const { title, definitionOfDone, seasonValues, existingSkills, capRemaining } = req.body || {};
    if (!title || typeof title !== 'string') {
        return res.status(400).json({ error: 'title is required' });
    }

    const dodArr = Array.isArray(definitionOfDone)
        ? definitionOfDone
        : typeof definitionOfDone === 'string' && definitionOfDone.trim()
            ? definitionOfDone.split(/\n+/).map((s) => s.trim()).filter(Boolean)
            : [];

    const userMessage = `Quest title: ${title}
Definition of done:
${dodArr.length ? dodArr.map((d) => `- ${d}`).join('\n') : '(none)'}

Season values: ${(Array.isArray(seasonValues) ? seasonValues : []).join(', ') || '(standalone)'}
Existing skills in registry: ${(Array.isArray(existingSkills) ? existingSkills : []).join(', ') || '(empty)'}
Capacity remaining: ${capRemaining ?? 12}`;

    const start = Date.now();
    try {
        const { query } = await import('@anthropic-ai/claude-agent-sdk');

        const options = {
            persistSession: false,
            maxTurns: 1,
            model: 'sonnet',
            systemPrompt: SKILL_CLASSIFIER_SYSTEM,
            tools: [],
        };

        const abortController = new AbortController();
        options.abortController = abortController;
        // 45s — Sonnet first-token latency under load can exceed 10s; longer
        // timeout prevents premature aborts that force the client into a retry loop.
        const timeout = setTimeout(() => abortController.abort(), 45_000);

        let text = '';
        const sdkMessages = [];
        try {
            for await (const message of query({ prompt: userMessage, options })) {
                sdkMessages.push(message);
                if (message.type === 'assistant' && message.message?.content) {
                    for (const block of message.message.content) {
                        if (block.type === 'text') text += block.text;
                    }
                }
            }
        } finally {
            clearTimeout(timeout);
        }

        // Capture the run to runs/llm-calls/ before parsing, so a non-JSON
        // (parse-failure) response is preserved in the corpus too.
        captureClaudeRun({
            agent: 'classify-quest-skills',
            model: 'sonnet',
            input: { prompt: userMessage, systemPrompt: SKILL_CLASSIFIER_SYSTEM },
            sdkMessages,
            durationMs: Date.now() - start,
            callsDir: LLM_CALLS_DIR,
        });

        let parsed;
        try {
            parsed = JSON.parse(text.trim());
        } catch (parseErr) {
            console.error('[classify-quest-skills] failed to parse model JSON:', text.slice(0, 200));
            return res.json({ skills: [], error: 'parse_failed' });
        }

        const skills = Array.isArray(parsed.skills)
            ? parsed.skills.filter((s) => typeof s === 'string' && s.length > 0).slice(0, 3)
            : [];

        const mergeProposal = parsed.mergeProposal && typeof parsed.mergeProposal.newCandidate === 'string'
            ? {
                newCandidate: parsed.mergeProposal.newCandidate,
                similarTo: parsed.mergeProposal.similarTo || '',
            }
            : undefined;

        const durationMs = Date.now() - start;
        console.log(`[classify-quest-skills] OK — ${durationMs}ms, ${skills.length} skills${mergeProposal ? ', merge proposal' : ''}`);

        return res.json(mergeProposal ? { skills, mergeProposal } : { skills });
    } catch (err) {
        const durationMs = Date.now() - start;
        console.error(`[classify-quest-skills] error after ${durationMs}ms:`, err && err.message ? err.message : err);
        return res.json({ skills: [], error: err && err.message ? err.message : 'unknown' });
    }
});

// =====================================================================
// Game State API — allows CLI / AI agents to read & edit game data
// =====================================================================

/**
 * In-memory copy of the game state, pushed by the web app via POST /api/game/state.
 * null means no state has been received yet.
 * On startup, restored from disk snapshot if available.
 */
const _snap = loadSnapshot();
let gameState = _snap?.gameState ?? null;
let gameStateVersion = _snap?.gameStateVersion ?? 0;

// Review drafts live in their OWN bridge store (NOT inside gameState) so the
// frontend's full-state push (POST /api/game/state) can't clobber agent-written
// daily/weekly drafts before the UI fetches them. Persisted in the snapshot.
let reviewDrafts = _snap?.reviewDrafts ?? [];

// Bridge-authoritative sync sidecar (phase 1). syncMeta/tombstones travel with
// the snapshot; recentMutationIds dedupes replays from the outbox (Phase 2).
let syncMeta = _snap?.syncMeta ?? {};
let tombstones = _snap?.tombstones ?? {};

// Bounded FIFO dedupe set — Sets preserve insertion order, so we evict the
// oldest once over the cap.
const recentMutationIds = new Set();
const RECENT_MUTATION_CAP = 2000;
function rememberMutationId(id) {
    recentMutationIds.add(id);
    if (recentMutationIds.size > RECENT_MUTATION_CAP) {
        recentMutationIds.delete(recentMutationIds.values().next().value);
    }
}

function requireGameState(res) {
    if (!gameState) {
        res.status(503).json({ error: 'No game state available. Open the web app first so it can sync.' });
        return null;
    }
    // A pre-v24 (flat) snapshot restored from disk lacks the nested clusters
    // every endpoint now reads/writes (entities/recurring/rewards/execution).
    // Treat it as unavailable rather than crashing on `state.entities.*` — the
    // web app re-syncs fresh nested state on load.
    if (!gameState.entities) {
        res.status(503).json({ error: 'Stale pre-v24 game state. Open the web app so it can re-sync.' });
        return null;
    }
    return gameState;
}

function generateId(prefix) {
    const randomPart = Math.random().toString(36).slice(2, 11);
    return `${prefix}_${Date.now()}_${randomPart}`;
}

function broadcastStateChange(patch) {
    broadcastSse({ type: 'state-patch', patch, version: gameStateVersion });
    debouncedPersist();
}

// --- Full state push / pull ---

app.post('/api/game/state', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    if (!isPlainObject(req.body)) return res.status(400).json({ error: 'Body must be a JSON object' });

    gameState = req.body;
    gameStateVersion += 1;
    debouncedPersist();
    scheduleDashboardWrite(gameState, VAULT_PATH);
    // telemetry corpus is written synchronously via /api/telemetry; flush retired (see plan)
    console.log(`[GAME API] State received (version ${gameStateVersion})`);
    return res.json({ status: 'ok', version: gameStateVersion });
});

app.get('/api/game/state', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const state = requireGameState(res);
    if (!state) return;
    return res.json({ version: gameStateVersion, state });
});

app.get('/api/game/state/version', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    return res.json({ version: gameStateVersion, available: gameState !== null });
});

app.get('/api/game/forecasts/board', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    try {
        return res.json(readForecastBoard());
    } catch (err) {
        if (err?.code === 'ENOENT') {
            return res.status(404).json({ error: 'forecast board not generated' });
        }
        if (err instanceof SyntaxError) {
            return res.status(500).json({ error: 'forecast board JSON parse failed' });
        }
        console.error('[FORECASTS] failed to read board:', err.message);
        return res.status(500).json({ error: err.message });
    }
});

app.patch('/api/game/forecasts/:id/user-estimate', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const id = req.params.id;
    const value = req.body?.userEstimate;
    const userEstimate = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(userEstimate) || userEstimate < 0 || userEstimate > 1) {
        return res.status(400).json({ error: 'userEstimate must be a number between 0 and 1' });
    }

    try {
        const board = readForecastBoard();
        const forecast = Array.isArray(board.forecasts)
            ? board.forecasts.find((item) => item?.id === id)
            : null;
        if (!forecast) return res.status(404).json({ error: 'forecast not found' });

        const updatedAt = new Date().toISOString();
        const previousHistory = Array.isArray(forecast.userEstimateHistory)
            ? forecast.userEstimateHistory
            : [];
        forecast.userEstimateHistory = [
            ...previousHistory,
            { probability: userEstimate, updatedAt },
        ].slice(-20);
        forecast.userEstimate = userEstimate;
        forecast.userEstimateUpdatedAt = updatedAt;

        writeForecastBoard(board);
        return res.json({ forecast });
    } catch (err) {
        if (err?.code === 'ENOENT') {
            return res.status(404).json({ error: 'forecast board not generated' });
        }
        if (err instanceof SyntaxError) {
            return res.status(500).json({ error: 'forecast board JSON parse failed' });
        }
        console.error('[FORECASTS] failed to update user estimate:', err.message);
        return res.status(500).json({ error: err.message });
    }
});

app.patch('/api/game/forecasts/:id/resolution', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const id = req.params.id;
    if (typeof req.body?.actualOutcome !== 'boolean') {
        return res.status(400).json({ error: 'actualOutcome must be boolean' });
    }

    try {
        const board = readForecastBoard();
        const forecast = Array.isArray(board.forecasts)
            ? board.forecasts.find((item) => item?.id === id)
            : null;
        if (!forecast) return res.status(404).json({ error: 'forecast not found' });

        forecast.actualOutcome = req.body.actualOutcome;
        forecast.resolvedAt = new Date().toISOString();

        writeForecastBoard(board);
        return res.json({ forecast });
    } catch (err) {
        if (err?.code === 'ENOENT') {
            return res.status(404).json({ error: 'forecast board not generated' });
        }
        if (err instanceof SyntaxError) {
            return res.status(500).json({ error: 'forecast board JSON parse failed' });
        }
        console.error('[FORECASTS] failed to resolve forecast:', err.message);
        return res.status(500).json({ error: err.message });
    }
});

// --- Bridge-authoritative mutations (phase 1, game-entity slice) ---

app.post('/api/game/mutations', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const state = requireGameState(res);
    if (!state) return;
    const batch = Array.isArray(req.body?.mutations) ? req.body.mutations : null;
    if (!batch) return res.status(400).json({ error: 'mutations[] required' });

    const ctx = { state, syncMeta, tombstones };
    const acks = [];
    let applied = 0;
    for (const m of batch) {
        if (m && m.mutationId && recentMutationIds.has(m.mutationId)) {
            acks.push({ mutationId: m.mutationId, ok: true, deduped: true });
            continue;
        }
        const r = applyMutation(ctx, m, {});
        if (m && m.mutationId) rememberMutationId(m.mutationId);
        if (r.ok && !r.skipped) applied += 1;
        if (!r.ok) console.warn(`[MUTATIONS] rejected ${m?.entity}/${m?.op} from ${m?.origin}: ${r.error}`, r.offending || '');
        acks.push({ mutationId: m?.mutationId, ...r });
    }

    if (applied > 0) {
        gameStateVersion += 1;
        broadcastStateChange({ type: 'mutations', count: applied });
    }
    return res.json({ version: gameStateVersion, acks });
});

// Pull endpoint for the frontend's reconnect merge (phase 2): authoritative
// game entities + their per-entity sync metadata + tombstones.
app.get('/api/game/entities', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const state = requireGameState(res);
    if (!state) return;
    return res.json({
        version: gameStateVersion,
        entities: {
            seasons: state.entities.seasons || [],
            quests: state.entities.quests || [],
            tasks: state.entities.tasks || [],
            habits: state.recurring?.habits || [],
        },
        syncMeta,
        tombstones,
    });
});

// --- Daily affirmation (auto-pulled from louisehay.com, cached in runs/affirmations.jsonl) ---

app.get('/affirmation/daily', async (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const today = affirmationLocalDateKey(); // local-date YYYY-MM-DD, matches the frontend
    const requestedDate = typeof req.query.date === 'string' ? req.query.date : null;

    // Past-date lookup: serve straight from the JSONL cache, no scrape, no
    // fallback. 404 if we never captured that day — the frontend uses that
    // signal to show an empty state instead of fabricating a quote.
    if (requestedDate && requestedDate !== today) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(requestedDate)) {
            return res.status(400).json({ error: 'invalid_date_format' });
        }
        const log = readAffirmationLog(AFFIRMATION_LOG);
        const hit = log.find(e => e.date === requestedDate);
        if (!hit) return res.status(404).json({ error: 'not_captured', date: requestedDate });
        return res.json({
            date: hit.date,
            text: hit.text,
            source: hit.source || 'louisehay.com',
            fromFallback: false,
        });
    }

    try {
        const result = await getDailyAffirmation({
            today,
            logPath: AFFIRMATION_LOG,
            fetchFn: async () => {
                const r = await fetch(LOUISE_HAY_URL, {
                    headers: { 'User-Agent': 'priaxis-bridge/1.0 (personal life-management app)' },
                });
                if (!r.ok) throw new Error(`HTTP ${r.status}`);
                return await r.text();
            },
        });
        return res.json(result);
    } catch (err) {
        console.error('[AFFIRMATION] handler error:', err);
        return res.status(500).json({ error: 'affirmation_fetch_failed' });
    }
});

// --- Overview ---

app.get('/api/game/overview', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const state = requireGameState(res);
    if (!state) return;

    const activeTasks = (state.entities.tasks || []).filter(t => t.status !== 'completed');
    const completedToday = (state.entities.tasks || []).filter(t => {
        if (t.status !== 'completed' || !t.completedAt) return false;
        return t.completedAt.slice(0, 10) === new Date().toISOString().slice(0, 10);
    });

    return res.json({
        ui: {
            language: lastAppState?.ui?.language === 'en' ? 'en' : 'zh',
        },
        seasons: {
            active: (state.entities.seasons || []).map(s => ({
                id: s.id, name: s.name, category: s.category, status: s.status,
            })),
            count: (state.entities.seasons || []).length,
        },
        quests: {
            active: (state.entities.quests || []).filter(q => q.status === 'active').map(q => ({
                id: q.id, title: q.title, progress: q.progress, status: q.status,
                important: q.important,
            })),
            totalActive: (state.entities.quests || []).filter(q => q.status === 'active').length,
            totalAll: (state.entities.quests || []).length,
        },
        tasks: {
            todo: activeTasks.filter(t => t.status === 'todo').length,
            inProgress: activeTasks.filter(t => t.status === 'in_progress').length,
            completedToday: completedToday.length,
            totalActive: activeTasks.length,
        },
    });
});

// --- Seasons CRUD ---

app.get('/api/game/seasons', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const state = requireGameState(res);
    if (!state) return;

    let seasons = [...(state.entities.seasons || [])];
    const statusFilter = req.query.status;
    if (statusFilter) seasons = seasons.filter(s => s.status === statusFilter);

    return res.json(seasons.map(s => ({
        id: s.id, name: s.name, description: s.description, category: s.category,
        values: s.values,
        status: s.status, startDate: s.startDate, endDate: s.endDate,
        important: s.important,
        createdAt: s.createdAt,
    })));
});

app.get('/api/game/seasons/:id', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const state = requireGameState(res);
    if (!state) return;

    const season = (state.entities.seasons || []).find(s => s.id === req.params.id);
    if (!season) return res.status(404).json({ error: 'Season not found' });

    return res.json(season);
});

app.post('/api/game/seasons', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const state = requireGameState(res);
    if (!state) return;
    if (!req.body.name) return res.status(400).json({ error: 'name is required' });

    const id = generateId('season');
    const now = new Date().toISOString();
    const category = req.body.category || 'career';
    const values = Array.isArray(req.body.values) && req.body.values.length > 0
      ? req.body.values
      : [category];

    const newSeason = {
        id,
        name: req.body.name,
        description: req.body.description || '',
        category: values[0],  // keep in sync with values[0] for back-compat
        values,
        startDate: req.body.startDate || now.slice(0, 10),
        endDate: req.body.endDate || undefined,
        status: req.body.status || 'active',
        createdAt: now,
        important: req.body.important === true || req.body.important === 'true' || false,
        deadline: req.body.deadline,
        context: req.body.context,
        motivation: req.body.motivation,
        attainable: req.body.attainable,
        reward: req.body.reward,
        rewardTitle: req.body.rewardTitle,
        rewardXP: req.body.rewardXP,
    };

    state.entities.seasons = [newSeason, ...(state.entities.seasons || [])];
    gameStateVersion += 1;
    bumpSyncMeta(syncMeta, id, 'user', new Date().toISOString());
    broadcastStateChange({ type: 'season.created', id });
    return res.json({ status: 'created', id, season: newSeason });
});

app.patch('/api/game/seasons/:id', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const state = requireGameState(res);
    if (!state) return;

    const idx = (state.entities.seasons || []).findIndex(s => s.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Season not found' });

    const allowed = ['name', 'description', 'category', 'values', 'status', 'startDate', 'endDate',
        'important', 'deadline', 'context', 'motivation', 'attainable',
        'reward', 'rewardTitle', 'rewardXP'];
    const updates = {};
    for (const key of allowed) {
        if (req.body[key] !== undefined) updates[key] = req.body[key];
    }
    // Phase 1 invariant: `values` must be a non-empty array. Sync `category = values[0]`
    // when valid; drop invalid patches so they can't corrupt season state via merge.
    if (updates.values !== undefined) {
        if (Array.isArray(updates.values) && updates.values.length > 0) {
            updates.category = updates.values[0];
        } else {
            delete updates.values;
        }
    }

    state.entities.seasons[idx] = { ...state.entities.seasons[idx], ...updates };
    gameStateVersion += 1;
    bumpSyncMeta(syncMeta, req.params.id, 'user', new Date().toISOString());
    broadcastStateChange({ type: 'season.updated', id: req.params.id, updates });
    return res.json({ status: 'updated', season: state.entities.seasons[idx] });
});

// --- Quests CRUD ---

app.get('/api/game/quests', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const state = requireGameState(res);
    if (!state) return;

    let quests = [...(state.entities.quests || [])];
    if (req.query.status) quests = quests.filter(q => q.status === req.query.status);
    if (req.query.seasonId) quests = quests.filter(q => q.seasonId === req.query.seasonId);

    return res.json(quests.map(q => ({
        id: q.id, title: q.title, description: q.description,
        progress: q.progress, status: q.status, important: q.important,
        deadline: q.deadline, seasonId: q.seasonId,
        createdAt: q.createdAt,
    })));
});

app.get('/api/game/quests/:id', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const state = requireGameState(res);
    if (!state) return;

    const quest = (state.entities.quests || []).find(q => q.id === req.params.id);
    if (!quest) return res.status(404).json({ error: 'Quest not found' });

    // Include linked tasks
    const linkedTasks = (state.entities.tasks || [])
        .filter(t => t.linkedMainQuestId === quest.id)
        .map(t => ({ id: t.id, name: t.name, status: t.status, important: t.important }));

    return res.json({ ...quest, linkedTasks });
});

app.post('/api/game/quests', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const state = requireGameState(res);
    if (!state) return;
    if (!req.body.title) return res.status(400).json({ error: 'title is required' });

    const id = generateId('mq');
    const now = new Date().toISOString();
    const newQuest = {
        id,
        title: req.body.title,
        description: req.body.description || '',
        createdAt: now,
        progressType: req.body.progressType || 'percentage',
        progress: 0,
        progressTracking: {
            mode: 'hybrid',
            linkedTasksCount: 0,
            completedTasksCount: 0,
            autoProgress: 0,
            manualProgress: 0,
        },
        status: req.body.status || 'active',
        important: req.body.important ?? false,
        seasonId: req.body.seasonId || undefined,
        deadline: req.body.deadline || undefined,
        unlockTime: req.body.unlockTime || undefined,
        startDate: req.body.startDate || undefined,
        definitionOfDone: req.body.definitionOfDone || undefined,
        context: req.body.context,
        motivation: req.body.motivation,
        reward: req.body.reward || undefined,
    };

    state.entities.quests = [newQuest, ...(state.entities.quests || [])];

    gameStateVersion += 1;
    bumpSyncMeta(syncMeta, id, 'user', new Date().toISOString());
    broadcastStateChange({ type: 'quest.created', id });
    return res.json({ status: 'created', id, quest: newQuest });
});

app.patch('/api/game/quests/:id', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const state = requireGameState(res);
    if (!state) return;

    const idx = (state.entities.quests || []).findIndex(q => q.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Quest not found' });

    // `progress` is DERIVED via recalculateQuestProgress (not directly settable);
    // the canonical importance flag is `important` (boolean), not `importance`.
    const allowed = ['title', 'description', 'status', 'important',
        'deadline', 'unlockTime', 'startDate', 'definitionOfDone', 'context', 'motivation', 'reward',
        'attainable', 'rewardTitle', 'rewardXP', 'seasonId'];
    const updates = {};
    for (const key of allowed) {
        if (req.body[key] !== undefined) updates[key] = req.body[key];
    }
    if (updates.status === 'completed' && !state.entities.quests[idx].completedAt) {
        updates.completedAt = new Date().toISOString();
    }

    state.entities.quests[idx] = { ...state.entities.quests[idx], ...updates };
    gameStateVersion += 1;
    bumpSyncMeta(syncMeta, req.params.id, 'user', new Date().toISOString());
    broadcastStateChange({ type: 'quest.updated', id: req.params.id, updates });
    return res.json({ status: 'updated', quest: state.entities.quests[idx] });
});

// --- Tasks CRUD ---

app.get('/api/game/tasks', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const state = requireGameState(res);
    if (!state) return;

    let tasks = [...(state.entities.tasks || [])];
    if (req.query.status) tasks = tasks.filter(t => t.status === req.query.status);
    if (req.query.questId) tasks = tasks.filter(t => t.linkedMainQuestId === req.query.questId);
    if (req.query.seasonId) tasks = tasks.filter(t => t.linkedSeasonId === req.query.seasonId || t.seasonId === req.query.seasonId);

    return res.json(tasks.map(t => ({
        id: t.id, name: t.name, status: t.status, important: t.important,
        effort: t.effort, taskType: t.taskType, deadline: t.deadline,
        linkedMainQuestId: t.linkedMainQuestId, linkedSeasonId: t.linkedSeasonId,
        pinned: t.pinned, createdAt: t.createdAt, completedAt: t.completedAt,
    })));
});

app.get('/api/game/tasks/:id', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const state = requireGameState(res);
    if (!state) return;

    const task = (state.entities.tasks || []).find(t => t.id === req.params.id);
    if (!task) return res.status(404).json({ error: 'Task not found' });
    return res.json(task);
});

app.post('/api/game/tasks', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const state = requireGameState(res);
    if (!state) return;
    if (!req.body.name) return res.status(400).json({ error: 'name is required' });

    const id = generateId('task');
    const now = new Date().toISOString();

    // Determine linkType
    let linkType = 'none';
    if (req.body.linkedMainQuestId) linkType = 'mainQuest';
    else if (req.body.linkedSeasonId) linkType = 'season';

    const newTask = {
        id,
        name: req.body.name,
        description: req.body.description || '',
        completed: false,
        status: 'todo',
        createdAt: now,
        linkType,
        linkedMainQuestId: req.body.linkedMainQuestId || undefined,
        linkedSeasonId: req.body.linkedSeasonId || undefined,
        seasonId: req.body.seasonId || req.body.linkedSeasonId || undefined,
        important: req.body.important ?? false,
        effort: req.body.effort || 'medium',
        taskType: req.body.taskType || 'tax',
        deadline: req.body.deadline || undefined,
        context: req.body.context,
        motivation: req.body.motivation,
    };

    state.entities.tasks = [newTask, ...(state.entities.tasks || [])];

    // Reverse DoD sync: mirror task name into linked quest's definitionOfDone,
    // matching the frontend's syncDodAppend behaviour in task-slice.ts.
    if (newTask.linkedMainQuestId) {
        const PREFIX_RE = /^[-*•]\s*|^\d+\.\s*/;
        const questIdx = (state.entities.quests || []).findIndex(q => q.id === newTask.linkedMainQuestId);
        if (questIdx !== -1) {
            const quest = state.entities.quests[questIdx];
            const trimmed = newTask.name.trim();
            const currentDod = quest.definitionOfDone || '';
            const alreadyPresent = currentDod.split('\n').some(
                line => line.trim().replace(PREFIX_RE, '').trim() === trimmed
            );
            if (!alreadyPresent) {
                const newDod = currentDod.trim()
                    ? `${currentDod.replace(/\n+$/, '')}\n- ${trimmed}`
                    : `- ${trimmed}`;
                state.entities.quests[questIdx] = { ...quest, definitionOfDone: newDod };
            }
        }
    }

    gameStateVersion += 1;
    bumpSyncMeta(syncMeta, id, 'user', new Date().toISOString());
    broadcastStateChange({ type: 'task.created', id });
    try { serverEmit(EVENTS_DIR, _telemetryRecentIds, { actor: 'system', entity: { type: 'task', id: newTask.id, name: newTask.name }, action: 'created', provenance: { source: 'bridge' } }); } catch (e) { console.error('[TELEMETRY] server-emit failed:', e.message); }
    return res.json({ status: 'created', id, task: newTask });
});

app.patch('/api/game/tasks/:id', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const state = requireGameState(res);
    if (!state) return;

    const idx = (state.entities.tasks || []).findIndex(t => t.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Task not found' });

    const allowed = ['name', 'description', 'status', 'important', 'effort', 'taskType',
        'deadline', 'pinned', 'context', 'motivation', 'attainable',
        'seasonId', 'linkedSeasonId', 'linkedMainQuestId'];
    const updates = {};
    for (const key of allowed) {
        if (req.body[key] !== undefined) updates[key] = req.body[key];
    }
    if (updates.status === 'completed' && !state.entities.tasks[idx].completedAt) {
        updates.completed = true;
        updates.completedAt = new Date().toISOString();
    }
    if (updates.status === 'in_progress' && !state.entities.tasks[idx].startedAt) {
        updates.startedAt = new Date().toISOString();
    }

    const prevTask = state.entities.tasks[idx];
    const diff = {};
    for (const key of Object.keys(updates)) {
        if (prevTask[key] !== updates[key]) diff[key] = { from: prevTask[key], to: updates[key] };
    }
    state.entities.tasks[idx] = { ...prevTask, ...updates };
    gameStateVersion += 1;
    bumpSyncMeta(syncMeta, req.params.id, 'user', new Date().toISOString());
    broadcastStateChange({ type: 'task.updated', id: req.params.id, updates });
    if (Object.keys(diff).length > 0) {
        try { serverEmit(EVENTS_DIR, _telemetryRecentIds, { actor: 'system', entity: { type: 'task', id: req.params.id, name: state.entities.tasks[idx].name }, action: 'updated', diff, provenance: { source: 'bridge' } }); } catch (e) { console.error('[TELEMETRY] server-emit failed:', e.message); }
    }
    return res.json({ status: 'updated', task: state.entities.tasks[idx] });
});

app.post('/api/game/tasks/:id/complete', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const state = requireGameState(res);
    if (!state) return;

    const idx = (state.entities.tasks || []).findIndex(t => t.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Task not found' });

    const now = new Date().toISOString();
    state.entities.tasks[idx] = {
        ...state.entities.tasks[idx],
        status: 'completed',
        completed: true,
        completedAt: now,
    };
    gameStateVersion += 1;
    bumpSyncMeta(syncMeta, req.params.id, 'user', new Date().toISOString());
    broadcastStateChange({ type: 'task.completed', id: req.params.id });
    try { serverEmit(EVENTS_DIR, _telemetryRecentIds, { actor: 'system', entity: { type: 'task', id: req.params.id, name: state.entities.tasks[idx].name }, action: 'completed', provenance: { source: 'bridge' } }); } catch (e) { console.error('[TELEMETRY] server-emit failed:', e.message); }
    return res.json({ status: 'completed', task: state.entities.tasks[idx] });
});

app.delete('/api/game/tasks/:id', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const state = requireGameState(res);
    if (!state) return;

    const idx = (state.entities.tasks || []).findIndex(t => t.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Task not found' });

    const removed = state.entities.tasks[idx];
    state.entities.tasks = state.entities.tasks.filter((_, i) => i !== idx);
    gameStateVersion += 1;
    makeTombstone(syncMeta, tombstones, req.params.id, new Date().toISOString());
    broadcastStateChange({ type: 'task.deleted', id: req.params.id });
    try { serverEmit(EVENTS_DIR, _telemetryRecentIds, { actor: 'system', entity: { type: 'task', id: req.params.id, name: removed.name }, action: 'deleted', snapshot: removed, provenance: { source: 'bridge' } }); } catch (e) { console.error('[TELEMETRY] server-emit failed:', e.message); }
    return res.json({ status: 'deleted', id: req.params.id, task: removed });
});

app.post('/api/game/tasks/:id/start', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const state = requireGameState(res);
    if (!state) return;

    const idx = (state.entities.tasks || []).findIndex(t => t.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Task not found' });

    const now = new Date().toISOString();
    state.entities.tasks[idx] = {
        ...state.entities.tasks[idx],
        status: 'in_progress',
        startedAt: state.entities.tasks[idx].startedAt || now,
    };
    gameStateVersion += 1;
    bumpSyncMeta(syncMeta, req.params.id, 'user', new Date().toISOString());
    broadcastStateChange({ type: 'task.started', id: req.params.id });
    try { serverEmit(EVENTS_DIR, _telemetryRecentIds, { actor: 'system', entity: { type: 'task', id: req.params.id, name: state.entities.tasks[idx].name }, action: 'started', provenance: { source: 'bridge' } }); } catch (e) { console.error('[TELEMETRY] server-emit failed:', e.message); }
    return res.json({ status: 'started', task: state.entities.tasks[idx] });
});

// --- Habits CRUD + checkin ---

app.get('/api/game/habits', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const state = requireGameState(res);
    if (!state) return;

    let habits = [...(state.recurring.habits || [])];
    if (req.query.status === 'active') habits = habits.filter(h => h.active === true);
    if (req.query.status === 'archived') habits = habits.filter(h => h.active === false);

    // streak / longestStreak / totalCompletions are NOT stored (derived on read
    // from completionHistory since v23b) — expose completionHistory + scheduling
    // fields so consumers can derive stats themselves (e.g. via habit_show).
    return res.json(habits.map(h => ({
        id: h.id, name: h.name, emoji: h.emoji, seasonId: h.seasonId,
        frequencyType: h.frequencyType, targetPerDay: h.targetPerDay,
        targetDaysPerWeek: h.targetDaysPerWeek, daysOfWeek: h.daysOfWeek,
        effort: h.effort, equipped: h.equipped, active: h.active,
        startDate: h.startDate, endDate: h.endDate, createdAt: h.createdAt,
        completionHistory: h.completionHistory || {},
    })));
});

app.get('/api/game/habits/:id', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const state = requireGameState(res);
    if (!state) return;

    const habit = (state.recurring.habits || []).find(h => h.id === req.params.id);
    if (!habit) return res.status(404).json({ error: 'Habit not found' });

    return res.json(habit);
});

app.post('/api/game/habits', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const state = requireGameState(res);
    if (!state) return;
    if (!req.body.name) return res.status(400).json({ error: 'name is required' });

    const id = generateId('habit');
    const now = new Date().toISOString();
    const newHabit = {
        id,
        name: req.body.name,
        description: req.body.description,
        emoji: req.body.emoji,
        seasonId: req.body.seasonId,
        frequencyType: req.body.frequencyType || 'daily',
        targetPerDay: req.body.targetPerDay || 1,
        targetDaysPerWeek: req.body.targetDaysPerWeek || undefined,
        daysOfWeek: req.body.daysOfWeek || undefined,
        effort: req.body.effort || undefined,
        startDate: req.body.startDate || undefined,
        endDate: req.body.endDate || undefined,
        reminderTime: req.body.reminderTime || undefined,
        active: true,
        completionHistory: {},
        challengeStartDate: req.body.challengeStartDate || new Date().toISOString().split('T')[0],
        challengeRound: req.body.challengeRound || 1,
        challengeTarget: req.body.challengeTarget || 100,
        challengeWindow: req.body.challengeWindow || 120,
        challengeCarryOver: req.body.challengeCarryOver || 0,
        equipped: false,
        createdAt: now,
    };

    state.recurring.habits = [newHabit, ...(state.recurring.habits || [])];
    gameStateVersion += 1;
    bumpSyncMeta(syncMeta, id, 'user', new Date().toISOString());
    broadcastStateChange({ type: 'habit.created', id });
    return res.json({ status: 'created', id, habit: newHabit });
});

app.patch('/api/game/habits/:id', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const state = requireGameState(res);
    if (!state) return;

    const idx = (state.recurring.habits || []).findIndex(h => h.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Habit not found' });

    const allowed = ['name', 'description', 'emoji', 'frequencyType',
        'targetPerDay', 'targetDaysPerWeek', 'daysOfWeek', 'effort',
        'startDate', 'endDate', 'active', 'seasonId', 'reminderTime',
        'challengeStartDate', 'challengeRound', 'challengeTarget', 'challengeWindow',
        'challengeCarryOver', 'equipped'];
    const updates = {};
    for (const key of allowed) {
        if (req.body[key] !== undefined) updates[key] = req.body[key];
    }

    state.recurring.habits[idx] = { ...state.recurring.habits[idx], ...updates };
    gameStateVersion += 1;
    bumpSyncMeta(syncMeta, req.params.id, 'user', new Date().toISOString());
    broadcastStateChange({ type: 'habit.updated', id: req.params.id, updates });
    return res.json({ status: 'updated', habit: state.recurring.habits[idx] });
});

app.post('/api/game/habits/:id/checkin', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const state = requireGameState(res);
    if (!state) return;

    const idx = (state.recurring.habits || []).findIndex(h => h.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Habit not found' });

    const habit = state.recurring.habits[idx];
    const now = new Date();
    const today = now.toISOString().split('T')[0];

    // completionHistory is the single source of truth. streak / longestStreak /
    // totalCompletions are DERIVED on read (deriveHabitStats, v23b) — the bridge
    // must only append to history, never maintain stored stat fields.
    if (!habit.completionHistory) habit.completionHistory = {};
    if (!habit.completionHistory[today]) habit.completionHistory[today] = { count: 0, timestamps: [] };
    habit.completionHistory[today].count += 1;
    habit.completionHistory[today].timestamps.push(now.toISOString());

    state.recurring.habits[idx] = habit;
    gameStateVersion += 1;
    bumpSyncMeta(syncMeta, req.params.id, 'user', new Date().toISOString());
    broadcastStateChange({ type: 'habit.checkin', id: req.params.id });
    try { serverEmit(EVENTS_DIR, _telemetryRecentIds, { actor: 'system', entity: { type: 'habit', id: req.params.id, name: habit.name }, action: 'checkin', provenance: { source: 'bridge' } }); } catch (e) { console.error('[TELEMETRY] server-emit failed:', e.message); }
    return res.json({ status: 'checked_in', habit });
});

// --- Rewards ---

app.get('/api/game/rewards', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const state = requireGameState(res);
    if (!state) return;

    let rewards = [...(state.rewards.pool || [])];
    if (req.query.status) rewards = rewards.filter(r => r.status === req.query.status);

    return res.json(rewards.map(r => ({
        id: r.id, rawText: r.rawText, verb: r.verb, object: r.object,
        quantity: r.quantity, unit: r.unit, emoji: r.emoji,
        status: r.status, sourceType: r.sourceType,
        createdAt: r.createdAt, redeemedAt: r.redeemedAt,
        sourceTaskName: r.sourceTaskName,
        // Unified source discriminator since persist v15 (legacy per-type
        // sourceTaskId/sourceChapterId/sourceSeasonId were removed).
        sourceId: r.sourceId,
    })));
});

app.post('/api/game/rewards/:id/redeem', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const state = requireGameState(res);
    if (!state) return;

    const idx = (state.rewards.pool || []).findIndex(r => r.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Reward not found' });
    if (state.rewards.pool[idx].status === 'redeemed') return res.status(400).json({ error: 'Reward already redeemed' });

    state.rewards.pool[idx].status = 'redeemed';
    state.rewards.pool[idx].redeemedAt = new Date().toISOString();

    gameStateVersion += 1;
    broadcastStateChange({ type: 'reward.redeemed', id: req.params.id });
    try { serverEmit(EVENTS_DIR, _telemetryRecentIds, { actor: 'system', entity: { type: 'reward', id: req.params.id, name: state.rewards.pool[idx].rawText || state.rewards.pool[idx].object || req.params.id }, action: 'redeemed', provenance: { source: 'bridge' } }); } catch (e) { console.error('[TELEMETRY] server-emit failed:', e.message); }
    return res.json({ status: 'redeemed', reward: state.rewards.pool[idx] });
});

app.post('/api/telemetry', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const { status, body } = handleTelemetry(EVENTS_DIR, _telemetryRecentIds, req.body);
    return res.status(status).json(body);
});

// --- Reviews (read-only) ---

app.get('/api/game/reviews', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const state = requireGameState(res);
    if (!state) return;

    const taskReviews = (state.entities.tasks || [])
        .filter(t => t.status === 'completed' && (t.review || t.reviewDetails))
        .map(t => ({
            id: t.id, name: t.name, status: t.status, completedAt: t.completedAt,
            review: t.review, reviewSatisfaction: t.reviewSatisfaction, reviewDetails: t.reviewDetails,
        }));

    const questReviews = (state.entities.quests || [])
        .filter(q => q.status === 'completed' && (q.review || q.reviewDetails))
        .map(q => ({
            id: q.id, title: q.title, status: q.status, completedAt: q.completedAt,
            review: q.review, reviewSatisfaction: q.reviewSatisfaction, reviewDetails: q.reviewDetails,
        }));

    if (req.query.type === 'task') return res.json(taskReviews);
    if (req.query.type === 'quest') return res.json(questReviews);
    return res.json({ tasks: taskReviews, quests: questReviews });
});

// --- Journal (read-only) ---

app.get('/api/game/journal/weekly', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const state = requireGameState(res);
    if (!state) return;

    let reviews = [...(state.weeklyReviews || [])];
    if (req.query.weekStart) reviews = reviews.filter(r => r.weekStartDate === req.query.weekStart);

    return res.json(reviews);
});

app.get('/api/game/journal/daily', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const state = requireGameState(res);
    if (!state) return;

    let entries = [...(state.dailySuccessJournal || [])];
    if (req.query.date) entries = entries.filter(e => e.date === req.query.date);

    return res.json(entries);
});

// --- Review Drafts ---

app.post('/api/game/review-drafts/generate', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const { type, date } = req.body;
    if (!type || !date) return res.status(400).json({ error: 'type and date required' });

    const state = requireGameState(res);
    if (!state) return;
    if (!state.pendingDraftRequests) state.pendingDraftRequests = [];
    state.pendingDraftRequests.push({ type, date, requestedAt: new Date().toISOString() });
    gameStateVersion += 1;
    broadcastStateChange({ type: 'draft-generation-requested', draftType: type, date });
    return res.json({ status: 'queued', type, date });
});

app.get('/api/game/review-drafts/:id', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const draft = reviewDrafts.find(d => d.id === req.params.id);
    if (!draft) return res.status(404).json({ error: 'Draft not found' });
    return res.json(draft);
});

app.get('/api/game/review-drafts', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    let drafts = [...reviewDrafts];
    if (req.query.type) drafts = drafts.filter(d => d.type === req.query.type);
    if (req.query.date) drafts = drafts.filter(d => d.date === req.query.date);
    if (req.query.status) drafts = drafts.filter(d => d.draftStatus === req.query.status);
    return res.json(drafts);
});

app.post('/api/game/review-drafts', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });

    const { type, date } = req.body;
    if (!type || !date) return res.status(400).json({ error: 'type and date are required' });

    const id = generateId('rd');
    const now = new Date().toISOString();

    const draft = {
        id,
        type,
        date,
        draftStatus: 'pending',
        isDraft: true,
        aiGenerated: true,
        createdAt: now,
        updatedAt: now,
        rawInput: req.body.rawInput || null,
        aiOutput: req.body.aiOutput || null,
        ...req.body.content,
        // After the spread: the traceId is the join key the verdict pairing
        // depends on — content must never be able to clobber it.
        traceId: req.body.traceId || null,
    };

    // Replace existing draft for same type+date
    const existingIdx = reviewDrafts.findIndex(d => d.type === type && d.date === date);
    if (existingIdx >= 0) {
        reviewDrafts[existingIdx] = draft;
    } else {
        reviewDrafts.unshift(draft);
    }

    gameStateVersion += 1;
    broadcastStateChange({ type: 'review-draft.created', id, draftType: type, date });
    return res.json({ status: 'created', id, draft });
});

app.patch('/api/game/review-drafts/:id', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });

    const idx = reviewDrafts.findIndex(d => d.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Draft not found' });

    const allowed = ['draftStatus', 'content', 'userFinal', 'rating', 'fieldsChanged'];
    const updates = {};
    for (const key of allowed) {
        if (req.body[key] !== undefined) updates[key] = req.body[key];
    }
    updates.updatedAt = new Date().toISOString();

    reviewDrafts[idx] = { ...reviewDrafts[idx], ...updates };
    gameStateVersion += 1;
    broadcastStateChange({ type: 'review-draft.updated', id: req.params.id });
    return res.json({ status: 'updated', draft: reviewDrafts[idx] });
});

// --- Verdicts (user accept/edit/reject of an AI draft → runs/verdicts) ---
app.post('/api/game/verdicts', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const b = req.body || {};
    if (!b.type || !b.outcome) return res.status(400).json({ error: 'type and outcome are required' });
    try {
        const verdict = buildVerdict({
            traceId: b.traceId ?? null,
            type: b.type,
            outcome: b.outcome,
            aiDraft: b.aiDraft ?? {},
            userFinal: b.userFinal ?? null,
            fieldsChanged: b.fieldsChanged ?? [],
            rating: b.rating ?? null,
            ts: b.ts,
        });
        appendVerdict(VERDICTS_DIR, verdict);
        return res.json({ status: 'recorded', traceId: verdict.traceId });
    } catch (err) {
        // Capture failure is swallowed — never block the client (spec): the
        // frontend POSTs best-effort, so a 200 status:'skipped' is enough.
        console.error('[VERDICTS] append failed:', err.message);
        return res.json({ status: 'skipped', error: 'verdict_append_failed' });
    }
});

// --- Memory search (case-bank retrieval; reads runs/cases/index.jsonl) ---
app.post('/api/game/memory/search', async (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const b = req.body || {};
    if (!b.query || typeof b.query !== 'string') return res.status(400).json({ error: 'query (string) is required' });
    const k = Number.isInteger(b.k) && b.k > 0 ? b.k : 3;
    try {
        const cases = loadIndexCached(CASES_INDEX);
        if (cases.length === 0) return res.json({ results: [], degraded: false });
        const [queryEmbedding] = await memoryEmbed([b.query]);
        const { results, degraded } = rankCases({ queryEmbedding, cases, filters: b.filters || {}, k });
        return res.json({ results, degraded });
    } catch (err) {
        console.error('[MEMORY] search failed:', err.message);
        return res.json({ results: [], degraded: true, error: 'search_failed' });
    }
});

// --- KG synthesis (pattern proposal) ---
app.post('/api/game/kg/synthesize', async (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const b = req.body || {};
    const k = Number.isInteger(b.k) && b.k > 0 ? b.k : 5;
    const weeks = Number.isInteger(b.weeks) && b.weeks > 0 ? b.weeks : 8;
    try {
        const existingPatterns = (kgState?.nodes || []).filter((n) => n.type === 'pattern');
        const { proposed, degraded } = await synthesizePatterns({
            root: PROJECT_ROOT, gameState, existingPatterns, k, weeks,
        });
        return res.json({ proposed, degraded });
    } catch (err) {
        console.error('[KG-SYNTH] failed:', err.message);
        return res.json({ proposed: [], degraded: true, error: 'synthesis_failed' });
    }
});

// --- Events (read-only) ---

app.get('/api/game/events', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const state = requireGameState(res);
    if (!state) return;

    let events = [...(state.execution.events || [])];
    if (req.query.type) events = events.filter(e => e.type === req.query.type);

    events.sort((a, b) => {
        const tsA = a.timestamp || '';
        const tsB = b.timestamp || '';
        return tsB.localeCompare(tsA);
    });

    const limit = Math.min(parseInt(req.query.limit) || 50, 200);
    events = events.slice(0, limit);

    return res.json(events);
});

// =====================================================================
// File-based State Endpoints (sandbox / FileJSONAdapter support)
// Enabled only when PRIAXIS_STORAGE=file
// =====================================================================

function requireFileStorage(res) {
    if (process.env.PRIAXIS_STORAGE !== 'file') {
        res.status(404).json({ error: 'File storage not enabled. Set PRIAXIS_STORAGE=file.' });
        return false;
    }
    return true;
}

function resolveStorePath(dataDir, storeName) {
    if (!/^[a-zA-Z0-9_-]+$/.test(storeName)) {
        return { error: 'Invalid store name' };
    }
    const resolvedDir = resolve(PROJECT_ROOT, dataDir);
    if (!resolvedDir.startsWith(PROJECT_ROOT + '/') && resolvedDir !== PROJECT_ROOT) {
        return { error: 'Invalid dataDir' };
    }
    return { filePath: join(resolvedDir, `${storeName}.json`), resolvedDir };
}

app.get('/state/:storeName', async (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    if (!requireFileStorage(res)) return;

    const { storeName } = req.params;
    const dataDir = req.query.dataDir || 'data';

    const resolved = resolveStorePath(dataDir, storeName);
    if (resolved.error) return res.status(400).json({ error: resolved.error });

    try {
        const content = await readFile(resolved.filePath, 'utf-8');
        return res.type('text/plain').send(content);
    } catch (err) {
        if (err.code === 'ENOENT') {
            return res.status(404).json({ error: 'Store file not found' });
        }
        return res.status(500).json({ error: err.message });
    }
});

app.put('/state/:storeName', express.text({ type: '*/*', limit: JSON_BODY_LIMIT }), async (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    if (!requireFileStorage(res)) return;

    const { storeName } = req.params;
    const dataDir = req.query.dataDir || 'data';

    const resolved = resolveStorePath(dataDir, storeName);
    if (resolved.error) return res.status(400).json({ error: resolved.error });

    try {
        await mkdir(resolved.resolvedDir, { recursive: true });
        await writeFile(resolved.filePath, req.body, 'utf-8');
        return res.json({ status: 'ok' });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
});

app.delete('/state/:storeName', async (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    if (!requireFileStorage(res)) return;

    const { storeName } = req.params;
    const dataDir = req.query.dataDir || 'data';

    const resolved = resolveStorePath(dataDir, storeName);
    if (resolved.error) return res.status(400).json({ error: resolved.error });

    try {
        await unlink(resolved.filePath);
    } catch (err) {
        // Idempotent — ignore if file doesn't exist
        if (err.code !== 'ENOENT') {
            return res.status(500).json({ error: err.message });
        }
    }
    return res.json({ status: 'ok' });
});

// =====================================================================
// End Game State API
// =====================================================================

// ==================== Knowledge Base Endpoint ====================

const KB_BASE_PATH = join(homedir(), 'O_Documents', 'KnowledgeBase', '01-Projects');

async function scanMdFiles(dir) {
    const results = [];
    try {
        const entries = await readdir(dir, { withFileTypes: true });
        for (const entry of entries) {
            const fullPath = join(dir, entry.name);
            if (entry.isDirectory()) {
                results.push(...await scanMdFiles(fullPath));
            } else if (entry.name.endsWith('.md')) {
                try {
                    const content = await readFile(fullPath, 'utf-8');
                    const fileStat = await stat(fullPath);
                    const firstHeading = content.match(/^#\s+(.+)$/m)?.[1] || entry.name.replace('.md', '');
                    const excerpt = content.slice(0, 500).replace(/\n+/g, ' ').trim();
                    results.push({
                        path: fullPath.replace(KB_BASE_PATH + '/', ''),
                        title: firstHeading,
                        excerpt,
                        mtime: fileStat.mtimeMs,
                    });
                } catch { /* skip unreadable files */ }
            }
        }
    } catch { /* directory doesn't exist or not readable */ }
    return results;
}

app.get('/api/kb/context', async (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const category = (req.query.category || '').toLowerCase();
    const limit = Math.min(parseInt(req.query.limit) || 3, 10);

    try {
        let files = await scanMdFiles(KB_BASE_PATH);

        if (category) {
            // Match by filename or content containing the category keyword
            const matched = files.filter(f =>
                f.path.toLowerCase().includes(category) ||
                f.excerpt.toLowerCase().includes(category)
            );
            files = matched.length > 0 ? matched : files;
        }

        // Sort by most recently modified
        files.sort((a, b) => b.mtime - a.mtime);

        const result = files.slice(0, limit).map(({ path, title, excerpt }) => ({ path, title, excerpt }));
        res.json({ files: result });
    } catch (err) {
        res.json({ files: [], error: 'KB scan failed: ' + err.message });
    }
});

// ==================== Knowledge Graph API ====================
// Mirrors the in-app KG store. Web app pushes state here; external tools query it.

let kgState = _snap?.kgState ?? { nodes: [], edges: [], lastSynthesis: null, synthesisCadence: 'weekly' };
let kgStateVersion = _snap?.kgStateVersion ?? 0;

app.post('/api/kg/state', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    if (!isPlainObject(req.body)) return res.status(400).json({ error: 'Body must be a JSON object' });
    kgState = req.body;
    kgStateVersion++;
    debouncedPersist();
    res.json({ status: 'ok', version: kgStateVersion });
});

app.get('/api/kg/state', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    res.json({ version: kgStateVersion, state: kgState });
});

// --- KG Query Endpoints ---

app.get('/api/kg/search', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const query = (req.query.query || '').toLowerCase();
    const maxResults = Math.min(parseInt(req.query.maxResults) || 20, 100);

    const results = (kgState.nodes || [])
        .filter(n => n.status !== 'rejected')
        .filter(n =>
            n.label.toLowerCase().includes(query) ||
            n.description.toLowerCase().includes(query) ||
            (n.tags || []).some(t => t.toLowerCase().includes(query))
        )
        .slice(0, maxResults);

    res.json(results);
});

app.get('/api/kg/values', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const minConfidence = parseFloat(req.query.minConfidence) || 0;

    const results = (kgState.nodes || []).filter(n =>
        n.type === 'value' && n.status === 'confirmed' && n.confidence >= minConfidence
    );
    res.json(results);
});

app.get('/api/kg/patterns', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const days = parseInt(req.query.days) || 0;
    const category = (req.query.category || '').toLowerCase();
    const cutoff = days > 0 ? Date.now() - days * 86400000 : 0;

    const results = (kgState.nodes || [])
        .filter(n => n.type === 'pattern' && n.status !== 'rejected')
        .filter(n => new Date(n.updatedAt).getTime() >= cutoff)
        .filter(n => !category || (n.tags || []).some(t => t.toLowerCase() === category));
    res.json(results);
});

app.get('/api/kg/goals', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const statusFilter = req.query.status;

    const results = (kgState.nodes || []).filter(n =>
        n.type === 'goal' &&
        n.status !== 'rejected' &&
        (!statusFilter || n.status === statusFilter)
    );
    res.json(results);
});

app.get('/api/kg/related', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const entityId = req.query.entityId;
    const depth = Math.min(parseInt(req.query.depth) || 1, 3);
    const maxResults = Math.min(parseInt(req.query.maxResults) || 20, 100);

    if (!entityId) return res.status(400).json({ error: 'entityId is required' });

    const visited = new Set();
    let frontier = new Set([entityId]);
    for (let d = 0; d < depth; d++) {
        const next = new Set();
        for (const nodeId of frontier) {
            for (const edge of (kgState.edges || [])) {
                if (edge.source === nodeId && !visited.has(edge.target)) next.add(edge.target);
                if (edge.target === nodeId && !visited.has(edge.source)) next.add(edge.source);
            }
        }
        for (const id of frontier) visited.add(id);
        frontier = next;
    }
    for (const id of frontier) visited.add(id);
    visited.delete(entityId);

    const linkedIds = (kgState.nodes || [])
        .filter(n => n.status !== 'rejected' && (n.linkedEntities || []).includes(entityId))
        .map(n => n.id);

    const resultIds = new Set([...visited, ...linkedIds]);
    const results = (kgState.nodes || [])
        .filter(n => resultIds.has(n.id) && n.status !== 'rejected')
        .slice(0, maxResults);

    res.json(results);
});

app.get('/api/kg/timeline', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const from = req.query.from;
    const to = req.query.to;
    if (!from || !to) return res.status(400).json({ error: 'from and to are required' });

    const fromMs = new Date(from).getTime();
    const toMs = new Date(to).getTime();

    const results = (kgState.nodes || [])
        .filter(n => n.status !== 'rejected')
        .filter(n => {
            const updated = new Date(n.updatedAt).getTime();
            const created = new Date(n.createdAt).getTime();
            return (updated >= fromMs && updated <= toMs) || (created >= fromMs && created <= toMs);
        });
    res.json(results);
});

app.get('/api/kg/edges', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const nodeId = req.query.nodeId;
    const typeFilter = req.query.type;
    if (!nodeId) return res.status(400).json({ error: 'nodeId is required' });

    const results = (kgState.edges || []).filter(edge =>
        (edge.source === nodeId || edge.target === nodeId) &&
        (!typeFilter || edge.type === typeFilter)
    );
    res.json(results);
});

// --- KG Mutation Endpoints (used by synthesis and review) ---

app.post('/api/kg/nodes', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const nodes = Array.isArray(req.body) ? req.body : [req.body];

    // Validate each node has required fields
    const requiredFields = ['id', 'type', 'label', 'status'];
    for (const node of nodes) {
        if (!isPlainObject(node)) {
            return res.status(400).json({ error: 'Each node must be a JSON object' });
        }
        for (const field of requiredFields) {
            if (!node[field]) {
                return res.status(400).json({ error: `Node missing required field: ${field}` });
            }
        }
    }

    if (!kgState.nodes) kgState.nodes = [];
    const existingNodeIds = new Set(kgState.nodes.map(n => n.id));
    const newNodes = nodes.filter(n => !existingNodeIds.has(n.id));
    kgState.nodes.push(...newNodes);
    kgStateVersion++;
    debouncedPersist();
    broadcastSse({ type: 'kg-state-patch', version: kgStateVersion });

    res.json({ ok: true, added: newNodes.length, version: kgStateVersion });
});

app.patch('/api/kg/nodes/:id', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const { id } = req.params;
    const updates = req.body;

    if (!kgState.nodes) return res.status(404).json({ error: 'No KG state' });
    const idx = kgState.nodes.findIndex(n => n.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Node not found' });

    const PATCHABLE_NODE_FIELDS = ['label', 'description', 'confidence', 'status', 'tags', 'linkedEntities'];
    const sanitized = {};
    for (const key of PATCHABLE_NODE_FIELDS) {
        if (key in updates) sanitized[key] = updates[key];
    }
    kgState.nodes[idx] = { ...kgState.nodes[idx], ...sanitized, updatedAt: new Date().toISOString() };
    kgStateVersion++;
    debouncedPersist();
    broadcastSse({ type: 'kg-state-patch', version: kgStateVersion });

    res.json({ ok: true, node: kgState.nodes[idx], version: kgStateVersion });
});

app.post('/api/kg/edges', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const edges = Array.isArray(req.body) ? req.body : [req.body];

    const requiredFields = ['id', 'source', 'target', 'type'];
    for (const edge of edges) {
        if (!isPlainObject(edge)) {
            return res.status(400).json({ error: 'Each edge must be a JSON object' });
        }
        for (const field of requiredFields) {
            if (!edge[field]) {
                return res.status(400).json({ error: `Edge missing required field: ${field}` });
            }
        }
    }

    if (!kgState.edges) kgState.edges = [];
    const existingEdgeIds = new Set(kgState.edges.map(e => e.id));
    const newEdges = edges.filter(e => !existingEdgeIds.has(e.id));
    kgState.edges.push(...newEdges);
    kgStateVersion++;
    debouncedPersist();
    broadcastSse({ type: 'kg-state-patch', version: kgStateVersion });

    res.json({ ok: true, added: newEdges.length, version: kgStateVersion });
});

// ==================== Engine: Epoch & Reward Endpoints ====================

let pendingEpochProposal = _snap?.pendingEpochProposal ?? null;
let pendingRewardProposals = _snap?.pendingRewardProposals ?? [];

// --- Epoch ---

app.get('/api/engine/epoch/proposal', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    res.json({ proposal: pendingEpochProposal });
});

app.post('/api/engine/epoch/proposal', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    if (!isPlainObject(req.body)) return res.status(400).json({ error: 'Body must be a JSON object' });
    pendingEpochProposal = req.body;
    debouncedPersist();
    console.log(`[ENGINE] Epoch proposal received: "${req.body.proposedEpoch?.name || '(unnamed)'}"`);
    res.json({ status: 'ok' });
});

app.post('/api/engine/epoch/accept', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    if (!pendingEpochProposal) return res.status(404).json({ error: 'No pending epoch proposal' });
    const accepted = pendingEpochProposal;
    pendingEpochProposal = null;
    debouncedPersist();
    console.log(`[ENGINE] Epoch accepted: "${accepted.proposedEpoch?.name}"`);
    broadcastSse({ type: 'epoch-transition', proposal: accepted });
    res.json({ status: 'ok', accepted });
});

app.post('/api/engine/epoch/reject', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    if (!pendingEpochProposal) return res.status(404).json({ error: 'No pending epoch proposal' });
    const rejected = pendingEpochProposal;
    pendingEpochProposal = null;
    debouncedPersist();
    console.log(`[ENGINE] Epoch rejected: "${rejected.proposedEpoch?.name}"`);
    res.json({ status: 'ok' });
});

// --- Rewards ---

app.get('/api/engine/rewards/pending', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    res.json({ rewards: pendingRewardProposals });
});

app.post('/api/engine/rewards/proposal', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    if (!isPlainObject(req.body)) return res.status(400).json({ error: 'Body must be a JSON object' });
    pendingRewardProposals.push(req.body);
    debouncedPersist();
    console.log(`[ENGINE] Reward proposal: "${req.body.proposedTitle}" for ${req.body.targetType}/${req.body.targetId}`);
    res.json({ status: 'ok' });
});

app.post('/api/engine/rewards/accept/:id', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const idx = pendingRewardProposals.findIndex(r => r.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Reward not found' });
    const [accepted] = pendingRewardProposals.splice(idx, 1);
    debouncedPersist();
    console.log(`[ENGINE] Reward accepted: "${accepted.proposedTitle}"`);
    broadcastSse({ type: 'reward-accepted', reward: accepted });
    res.json({ status: 'ok', accepted });
});

app.post('/api/engine/rewards/reject/:id', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    const idx = pendingRewardProposals.findIndex(r => r.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Reward not found' });
    const [rejected] = pendingRewardProposals.splice(idx, 1);
    debouncedPersist();
    console.log(`[ENGINE] Reward rejected: "${rejected.proposedTitle}"`);
    res.json({ status: 'ok' });
});

// ==================== Council Session Logging ====================

app.post('/api/council/sessions', async (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    if (!Array.isArray(req.body?.messages)) return res.status(400).json({ error: 'Body must have messages array' });

    const date = new Date().toISOString().slice(0, 10);
    const dir = join(PROJECT_ROOT, 'runs', 'council-sessions');
    await mkdir(dir, { recursive: true });
    const filePath = join(dir, `${date}.jsonl`);

    const entry = {
        timestamp: new Date().toISOString(),
        mentorId: req.body.mentorId || null,
        messages: req.body.messages,
    };
    await appendFile(filePath, JSON.stringify(entry) + '\n', 'utf8');

    console.log(`[COUNCIL] Session logged: ${req.body.messages.length} messages, mentor: ${entry.mentorId}`);
    res.json({ status: 'ok' });
});

// ==================== State Export Endpoint ====================
// Allows external tools (Claude Code, cron jobs) to read the last known app state.
// The browser app pushes state here; external tools read it.

let lastAppState = null;
let lastAppStateTimestamp = null;
const _telemetryRecentIds = makeRecentIdSet();

app.post('/api/state/push', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    lastAppState = req.body;
    lastAppStateTimestamp = new Date().toISOString();
    // telemetry corpus is written synchronously via /api/telemetry; flush retired (see plan)
    res.json({ ok: true, timestamp: lastAppStateTimestamp });
});

app.get('/api/state/snapshot', (req, res) => {
    if (!isAuthorized(req)) return res.status(401).json({ error: 'Unauthorized' });
    if (!lastAppState) {
        return res.json({ error: 'No state available. Open the app first.', state: null });
    }
    res.json({
        timestamp: lastAppStateTimestamp,
        state: lastAppState,
    });
});

// Final error handler: return JSON instead of HTML 500 pages.
// Must be registered after all routes.
app.use((err, _req, res, _next) => {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[BRIDGE ERROR] Unhandled middleware error:', message);
    if (!res.headersSent) {
        return res.status(500).json({ error: message });
    }
});

app.listen(PORT, HOST, () => {
    console.log(`
  🌉 MCP Bridge running at http://${HOST}:${PORT}
  📡 SSE Endpoint: http://${HOST}:${PORT}/sse
  📨 Message Endpoint: http://${HOST}:${PORT}/message
  🎮 Game API: http://${HOST}:${PORT}/api/game/overview
  `);

    // Event-export retention sweep: drop runs/events/*.jsonl older than
    // EVENTS_RETENTION_DAYS days. Boot once + once every 24h.
    console.log(`[TELEMETRY] event retention: ${Number(process.env.EVENTS_RETENTION_DAYS) || 0} days (0 = never delete)`);
    sweepEventsSafe();
    setInterval(sweepEventsSafe, EVENT_SWEEP_INTERVAL_MS);

    // Catch-up affirmation fetch: if the pm2 cron missed today (laptop asleep
    // at 10:00, network outage, etc.), this fires whenever the bridge starts
    // and lazily fills the gap. Idempotent — cache hit short-circuits.
    (async () => {
        const today = affirmationLocalDateKey();
        try {
            const result = await getDailyAffirmation({
                today,
                logPath: AFFIRMATION_LOG,
                fetchFn: async () => {
                    const r = await fetch(LOUISE_HAY_URL, {
                        headers: { 'User-Agent': 'priaxis-bridge/1.0 (personal life-management app)' },
                    });
                    if (!r.ok) throw new Error(`HTTP ${r.status}`);
                    return await r.text();
                },
            });
            if (!result.fromFallback) {
                console.log(`[AFFIRMATION] startup catch-up ok: ${result.date} — "${result.text}"`);
            } else {
                console.warn(`[AFFIRMATION] startup catch-up fell back (no network or scrape failed) for ${today}`);
            }
        } catch (err) {
            console.error('[AFFIRMATION] startup catch-up error:', err);
        }
    })();
});
