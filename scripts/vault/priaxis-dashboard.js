import { dirname, resolve } from 'path';
import { mkdirSync, writeFileSync } from 'fs';

const WRITE_THROTTLE_MS = 10_000;
const DASHBOARD_REL_PATH = 'Priaxis/priaxis-dashboard.md';

let writeTimer = null;
let lastWriteMs = 0;
let pendingState = null;

function fmtDate(iso) {
    if (!iso) return '';
    return String(iso).slice(0, 10);
}

export function renderPriaxisDashboard(state) {
    const now = new Date();
    const lines = [];

    lines.push('# Priaxis Dashboard');
    lines.push('');
    lines.push(`> Auto-generated ${now.toISOString()} — updates on state changes. Do not edit manually.`);
    lines.push('');

    const seasons = (state.entities.seasons || []).filter(s => s.status === 'active');
    const allQuests = state.entities.quests || [];
    const activeQuests = allQuests.filter(q => q.status === 'active');

    lines.push(`## Active Seasons (${seasons.length})`);
    lines.push('');
    if (seasons.length === 0) {
        lines.push('_No active seasons._');
    } else {
        for (const s of seasons) {
            const chapCount = (s.chapters || []).length;
            const activeInSeason = activeQuests.filter(q => q.seasonId === s.id).length;
            const cat = s.category ? ` · ${s.category}` : '';
            lines.push(`- **${s.name}**${cat} — ${chapCount} chapters, ${activeInSeason} active quests`);
            if (s.description) lines.push(`  ${s.description}`);
        }
    }
    lines.push('');

    lines.push(`## Active Quests (${activeQuests.length})`);
    lines.push('');
    if (activeQuests.length === 0) {
        lines.push('_No active quests._');
    } else {
        const seasonIds = new Set(seasons.map(s => s.id));
        const groups = new Map();
        for (const q of activeQuests) {
            const key = q.seasonId && seasonIds.has(q.seasonId) ? q.seasonId : '__orphan__';
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(q);
        }
        for (const [seasonId, quests] of groups.entries()) {
            const season = seasons.find(s => s.id === seasonId);
            const label = season ? season.name : 'Unassigned';
            lines.push(`### ${label}`);
            lines.push('');
            for (const q of quests) {
                const star = q.importance === 'important' || q.important ? ' ⭐' : '';
                const deadline = q.deadline ? ` · due ${fmtDate(q.deadline)}` : '';
                const effort = q.effort ? ` · ${q.effort}` : '';
                const progress = typeof q.progress === 'number' && q.progress > 0 ? ` · ${q.progress}%` : '';
                lines.push(`- ${q.title}${star}${deadline}${effort}${progress}`);
            }
            lines.push('');
        }
    }

    const today = now.toISOString().slice(0, 10);
    const activeTasks = (state.entities.tasks || []).filter(t => t.status === 'todo' || t.status === 'in_progress');
    const todayOrOverdue = activeTasks.filter(t => t.deadline && fmtDate(t.deadline) <= today);
    lines.push(`## Today & Overdue Tasks (${todayOrOverdue.length})`);
    lines.push('');
    if (todayOrOverdue.length === 0) {
        lines.push('_Nothing due today._');
    } else {
        todayOrOverdue.sort((a, b) => fmtDate(a.deadline).localeCompare(fmtDate(b.deadline)));
        for (const t of todayOrOverdue) {
            const marker = t.status === 'in_progress' ? '[/]' : '[ ]';
            const due = fmtDate(t.deadline);
            const overdue = due < today ? ` · overdue (${due})` : '';
            lines.push(`- ${marker} ${t.name}${overdue}`);
        }
    }
    lines.push('');

    return lines.join('\n');
}

function writeNow(state, vaultPath) {
    try {
        const target = resolve(vaultPath, DASHBOARD_REL_PATH);
        const vaultAbs = resolve(vaultPath);
        if (target !== vaultAbs && !target.startsWith(vaultAbs + '/')) {
            throw new Error('Dashboard path escapes vault');
        }
        const markdown = renderPriaxisDashboard(state);
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, markdown, 'utf8');
        lastWriteMs = Date.now();
    } catch (err) {
        console.error('[DASHBOARD] Failed to write:', err.message);
    }
}

export function scheduleDashboardWrite(state, vaultPath) {
    if (!vaultPath || !state) return;
    pendingState = state;
    const sinceLast = Date.now() - lastWriteMs;
    if (sinceLast >= WRITE_THROTTLE_MS) {
        writeNow(pendingState, vaultPath);
        pendingState = null;
        return;
    }
    if (writeTimer) return;
    writeTimer = setTimeout(() => {
        writeTimer = null;
        if (pendingState) {
            writeNow(pendingState, vaultPath);
            pendingState = null;
        }
    }, WRITE_THROTTLE_MS - sinceLast);
}
