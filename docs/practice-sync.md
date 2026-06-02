# Practice Sync — LLMs-from-scratch ↔ Priaxis

Automatic one-way sync from interview practice progress in the `LLMs-from-scratch` project to Priaxis quests. The user practices in Claude Code (LeetCode, ML topics, study); progress lands as a markdown file; a `Stop` hook fires after every Claude response and runs a sync script that updates any active Priaxis quest tagged with a `skill:` marker.

This doc is the source of truth for the contract. Editing scripts/CLAUDE.md should defer to this file.

## Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│  LLMs-from-scratch (Claude Code project)                         │
│                                                                  │
│  user → /leetcode | /practice | /study                           │
│           │                                                      │
│           ▼                                                      │
│  ~/.claude/projects/.../memory/project_practice_progress.md      │
│           │                                                      │
│           │ on Stop hook (after every Claude response)           │
│           ▼                                                      │
│  .claude/settings.local.json → sync-practice-hook.sh             │
│           │ (background, exit 0)                                 │
└───────────┼──────────────────────────────────────────────────────┘
            │
            ▼
┌──────────────────────────────────────────────────────────────────┐
│  earth-online-game (Priaxis)                                     │
│                                                                  │
│  scripts/integrations/practice-sync/sync-practice-hook.sh                                   │
│           │                                                      │
│           ▼                                                      │
│  scripts/integrations/practice-sync/sync-practice-progress.js                              │
│   1. Read progress file (markdown tables)                        │
│   2. Compute metrics (medium/hard solved, topics ready/studied)  │
│   3. GET /api/game/state from bridge                             │
│   4. Filter quests where context contains skill:X                │
│   5. PATCH each changed quest's progress %                       │
│           │                                                      │
│           ▼                                                      │
│  ~/.claude/logs/practice-sync.log  (always)                      │
└──────────────────────────────────────────────────────────────────┘
```

## Components

| Component | Path | Notes |
|---|---|---|
| Claude Code Stop hook | `LLMs-from-scratch/.claude/settings.local.json` | Project-local, gitignored. Fires after every Claude response in that project. |
| Hook wrapper | `earth-online-game/scripts/integrations/practice-sync/sync-practice-hook.sh` | Backgrounds the sync, redirects output to log, always `exit 0`. |
| Sync script | `earth-online-game/scripts/integrations/practice-sync/sync-practice-progress.js` | Reads markdown tables from the progress file, talks to bridge via REST. |
| Progress source | `~/.claude/projects/-Users-zhangmeiru-O-Documents-Projects-LLMs-from-scratch/memory/project_practice_progress.md` | Written by `/leetcode`, `/practice`, `/study` skills as they record sessions. |
| Log | `~/.claude/logs/practice-sync.log` | Append-only. Each hook fire writes a timestamp + script output. |
| Bridge | port 3002 | Must be running (`pm2 list` or `./scripts/bridge/start-bridge.sh status`) and web app must be open. |

## Quest contract

For a Priaxis quest to participate in the sync, it must:

### 1. Carry a `skill:X` marker in its context field

The script extracts the tag with this regex (in `extractSkillTag`):

```js
const match = context.match(/skill:(\w+)/);
```

- Match is **case-sensitive**: `skill:leetcode`, NOT `Skill:LeetCode`
- Only the **first** match wins if multiple are present
- Recognized values: `leetcode`, `practice`, `study`. Others are ignored.

### 2. Encode targets in `definitionOfDone`

The script parses targets from DoD using these regex patterns (case-insensitive):

| Tag | Patterns parsed | Example DoD |
|---|---|---|
| `skill:leetcode` | `(\d+)\s*medium` and `(\d+)\s*hard` | `- [ ] 150 medium problems solved`<br>`- [ ] 50 hard problems solved` |
| `skill:practice` | `(\d+)\s*topic` | `- [ ] 15 topics at interview-ready` |
| `skill:study` | `(\d+)\s*topic` | `- [ ] 15 topics studied` |

The literal words `medium`, `hard`, `topic` must appear with a number in front. Other text in DoD is ignored — you can write whatever bullets/notes you like alongside.

### Metric computation

| Metric | Source table in progress file | Logic |
|---|---|---|
| `mediumSolved` / `hardSolved` | LeetCode Sessions | Counts rows where `optimal` or `passed` ∈ `{yes, ✓, true}` and `difficulty` matches |
| `interviewReady` | Topic Readiness Summary | Counts rows where `readiness` ∈ `{Interview-ready, Mastered}` |
| `studied` | Topic Readiness Summary | Counts rows where `studied` column is non-empty and not `-` |

### Progress percentage

```
progress = min(100, round(done / target * 100))
```

For leetcode: `done = min(mediumSolved, mediumTarget) + min(hardSolved, hardTarget)`. Capping per difficulty prevents overshooting one bucket from masking the other.

## Idempotency

The sync is safe to run frequently:

- **No-change short-circuit**: each quest is patched only if `quest.progress !== newProgress`. The script logs but doesn't write.
- **No state on the script side**: a single GET + zero or more PATCHes per run.
- **No partial writes**: progress is the only field updated per quest.

This is why a `Stop` hook (firing after every Claude response) is acceptable — most invocations are no-ops.

## Editing linked quests safely

| Action | Safe? |
|---|---|
| Rename quest title | ✅ |
| Move quest between seasons | ✅ |
| Edit non-target text in description or DoD | ✅ |
| Add/remove other quests in the same season | ✅ |
| Manually mark quest complete | ✅ (sync will overwrite progress, not status) |
| Change target numbers (e.g. `150 medium` → `200 medium`) | ✅ — sync re-reads and recomputes |
| Remove the `skill:X` tag | ❌ — sync ignores the quest entirely |
| Typo the tag (`skill:Leetcode`, `skill:leet-code`) | ❌ — regex won't match |
| Drop the count keywords from DoD | ❌ — target becomes 0, quest stays at 0% |
| Use a tag the script doesn't recognize | ❌ — silently ignored |

## Extending

### Adding a new skill type (e.g. `skill:systemdesign`)

1. Add a new branch in `syncQuest` (in `sync-practice-progress.mjs`) — see the existing `if (tag === 'leetcode')` blocks
2. Decide what metric the new skill maps to and add a computeXMetrics function if needed
3. Decide what DoD keyword the target uses (e.g., `N problem`, `N system`) and parse it with a regex
4. Add a new section header to the progress file in `LLMs-from-scratch` if the source data lives in a new table
5. Update this doc and `scripts/README.md` to document the new tag

### Changing the tag convention (e.g. `skill:` → `domain:`)

Update the regex in `extractSkillTag` and search/replace tags in existing quests. Update this doc.

### Sync direction

Currently one-way: `LLMs-from-scratch → Priaxis`. If you ever want bidirectional sync (e.g., marking a Priaxis quest complete should reflect back into the practice progress file), you'd need a separate script or extend the existing one — there's no read-back today.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Log shows "No quests with skill: tags found" | No active quest has a `skill:X` marker | Add the marker to the relevant quest's `context` field |
| Log shows "Cannot reach bridge" | Bridge not running OR web app closed | `./scripts/bridge/start-bridge.sh status`; restart with `./scripts/bridge/start-bridge.sh`; ensure web app is open |
| Quest progress stuck at 0% | DoD missing count keywords, OR tag typo | Check the quest's `context` and `definitionOfDone` against the contract above |
| Quest shows wrong percentage | Targets don't match what you intended in DoD | Run `node scripts/integrations/practice-sync/sync-practice-progress.js --dry-run --verbose` to see what targets the script parsed |
| Hook seems to do nothing | Hook not installed in `LLMs-from-scratch/.claude/settings.local.json`, OR working in wrong project | Check `tail ~/.claude/logs/practice-sync.log` for timestamps |
| Log file growing too large | Hook fires often (every Claude response) | Rotate manually: `mv ~/.claude/logs/practice-sync.log{,.old}` |

### Manual run for debugging

```bash
# Dry run with verbose output — won't change anything in Priaxis
node scripts/integrations/practice-sync/sync-practice-progress.js --dry-run --verbose

# Real run
node scripts/integrations/practice-sync/sync-practice-progress.js
```

## Why the sync is one-way

Practice progress is the source of truth. Priaxis is a view/dashboard. If the user marks a quest complete in Priaxis but the underlying practice data doesn't support it, the next sync would overwrite the progress percentage anyway. To avoid the contradiction, only the practice data drives the numbers.

Quest **status** (active, complete) is not touched by the sync — the user controls that manually.
