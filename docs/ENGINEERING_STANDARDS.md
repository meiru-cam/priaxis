# Priaxis Engineering Standards

Last updated: 2026-04-06

Applies to all new features, refactors, and bug fixes.

## 1. Core Principles

1. Correct behavior first, then optimize structure.
2. New features must support both Chinese and English.
3. No business logic in components — complex logic goes in `lib/`, `services/`, `stores/helpers/`.
4. Destructive AI/automated operations require a confirmation layer.
5. Public-repo standard: never track real API keys; run security checks before publishing.

## 2. Layering

| Layer | Directory | Responsibility |
|-------|-----------|----------------|
| UI | `features/*` | Page composition and interaction — no heavy computation |
| State | `stores/*` | Zustand slices and domain actions, may call helper pure functions |
| Services | `services/*` | AI integration, cross-module orchestration |
| Libraries | `lib/*` | Pure utilities, no UI dependencies |
| Docs | `docs/*` | Behavior and constraint documentation, updated with feature changes |

## 3. File & Complexity Limits

- Single file: ~600 lines max; extract helpers/content modules beyond that.
- Single function: ~80 lines max; extract sub-functions beyond that.
- Extraction priority: reusable pure functions > constants/config > content/prompts.
- After extraction: behavior must be unchanged, `lint + build` must pass.

## 4. State Management (Zustand + Immer)

- Action naming: verbs — `addX`, `updateX`, `deleteX`, `recalculateX`.
- Business computation happens in actions, not in UI.
- Data migration lives in `game-store.ts` versioned migration logic.
- Log-type state (tasks, resources, events) must be atomic and traceable.

## 5. i18n

Single translation file: `src/lib/i18n/translations.ts`

```typescript
'my.new_key': { zh: '...', en: '...' },
```

Adding a key is one step — `TranslationKey` type is auto-derived.

Rules:
- No hardcoded user-facing strings in `.tsx`/`.ts`.
- Key naming by feature prefix: `task.*`, `quest.*`, `rewards.*`.
- AI service content (mentor prompts, tool descriptions) stays in its own service/lib files — not in translations.ts.

## 6. Forms & Accessibility

- Every input needs `id` + `name`.
- Every input needs an accessible name: `<label htmlFor>`, `aria-label`, or `aria-labelledby`.
- Group headings: use `fieldset/legend` or standalone heading, not `Label as="div"`.
- Interactive elements (buttons, stickers) need consistent `aria-label`.

## 7. AI & Tool Calling

- API calls go through the MCP bridge — keys stay in server-side `.env` only.
- **In-app AI** is limited to the `analyzeCompletion` / `analyzeTaskCompletion` review flow (`services/ai-analysis.ts` + `lib/ai/provider-proxy.ts` → bridge `/ai/claude/query`, Claude) and the Sonnet quest-skill classifier (`POST /classify-quest-skills`). The AI Hub mentor chat, Gemini design/analysis services, and `ai-hub-service.ts` were removed (AI Hub in v1.6; whole `src/lib/ai/tools/` subsystem in PR #49). Coach / review / plan flows live in the Priaxis Claude Code plugin via the MCP bridge.
- **Scheduled agents** (e.g. `review-agent`) run on **DeepSeek** via the bridge loop — `POST /ai/deepseek/query` → `runAgent()` (`scripts/ai/agent-loop.js`) — with every run captured to `runs/llm-calls/`. In-app completion-review stays on Claude. The in-app reflection "report" generator (`callLLM()` in `services/llm-client.ts`) is wired to the **same DeepSeek route** (`/mcp/ai/deepseek/query` via the vite proxy), so "Regenerate" produces a real narrative captured to `runs/llm-calls/` (tagged `reflection:<period>`); it degrades to the structured report on bridge/network error.
- AI failures must have deterministic fallback — never block the main flow.

## 8. Security

- `.env`, `*.backup` must stay in `.gitignore`.
- Pre-publish checks: `npm run lint`, `npm run build`.
- Key leak response: rotate immediately, then clean git history if needed.
- No real API keys or absolute local paths in frontend source.

## 9. Commits

Format:
- `fix:` — behavior fix
- `feat:` — new feature
- `refactor:` — structural change, no behavior change
- `chore:` — tooling, docs, CI

One commit = one type of change (easier to revert).

Pre-commit checklist:
1. i18n keys added for new user-facing strings
2. Form inputs have accessible names
3. `lint + build` pass
4. Corresponding `docs/tabs/*` or architecture docs updated
