# Docs Overview

Documentation for Priaxis — a gamified life management app.

## Architecture & Standards

- `ARCHITECTURE.md` — Project structure, stores (13 slices + 5 standalone), hierarchy, i18n, tech stack
- `ENGINEERING_STANDARDS.md` — Layering, complexity limits, i18n rules, accessibility, AI tool conventions
- `SYSTEM_EVENTS.md` — Dual event system (game vs planner), task logs, AI architecture (Monitor + Plugin)
- `architecture-debt.md` — Known structural debt and follow-up plans
- `progress-propagation.md` — Upward progress propagation formulas and edge cases

## External Integrations

- `practice-sync.md` — Practice progress sync from `LLMs-from-scratch` to Priaxis quests via a Claude Code Stop hook. Contract, architecture, troubleshooting.

## Feature Docs (by tab)

See `tabs/README.md`. Live tabs: `daily`, `season`, `quest` (kept alongside `/season`), `forecast`, `rewards`, `reflection`. The old `/weekly` tab redirects to `/reflection?period=week` since v1.4 (PR #42); `/command-center` redirects to `/season?view=timeline`. AI/coach features now live in the Priaxis Claude Code plugin (`/coach`, `/review`, `/plan`).

## UI Specs

- `ui/design-system.md` — Cross-feature design tokens and component contracts (note: kit-spec sections that predate the v1.0 reality-model pivot are flagged in the file itself; vocabulary now omits the Chapter tier)

> The 2026-03-07 task-modal spec + acceptance checklist were archived 2026-05-19 — see `_archive/2026-03-07-task-modal-*.md`.

## Implementation Plans & Specs (Superpowers)

Design specs and implementation plans generated during phased development.

- `superpowers/specs/` — Live design specs (UI/feature work in progress)
- `superpowers/plans/` — Live implementation plans (task breakdowns)
- `superpowers/_archive/` — Shipped specs/plans, kept for historical reference
- `superpowers/follow-ups/` — Tracked follow-up items from completed work
- `superpowers/brainstorm/` — Brainstorming memos predating formal specs

## Archive

`_archive/` — Superseded docs (early Chinese-language docs, removed AI Hub / Council / Monitor specs, old phase docs, dated status reports).

## Doc Maintenance Rules

- Feature behavior changes → update `tabs/*` first
- Cross-tab mechanism changes → sync this README + relevant arch docs
- If code and docs conflict, code is source of truth — update docs in the same iteration
- Shipped specs/plans should move to `superpowers/_archive/`. Active or deferred work stays in `specs/` and `plans/`.
