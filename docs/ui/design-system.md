# Priaxis Design System

> A reference design system for **Priaxis** — a richly themed, gamified
> personal time + goal management app. This package contains the brand's
> typography, color, iconography, components, and high-fidelity UI kit for
> use in production code, prototypes, slides, and marketing assets.

---

## What is Priaxis?

**Priaxis** (codename *earth-online-game*, branded **YOLO** in the app icon)
is a **personal time + goal management system** that wraps a serious
planning model rooted in self-knowledge (per the v1.0+ reality-model pivot). The user's life is structured as a three-tier hierarchy of real-world work:

> **Season** → **Quest** → **Task**
> *(主线 → 副本 → 任务)*

> The earlier four-tier model with **Chapter** between Season and Quest, and the RPG framings noted later in this kit, predate the pivot — see `docs/ROADMAP.md` v1.0 onward and `docs/FEATURES.md` for the current model.

…with daily execution, habit tracking, period-aware reflection (Day / Week / Month / Quarter / Year), knowledge graphs, pomodoro focus sessions, an Eisenhower-style 4-quadrant view (重要/紧急), Metaculus-style forecasting, and **per-skill real-world XP** (`personalSkills` slice). Aggregate XP / level / RPG-archetype skills are write-frozen behind `GAME_WRITES_FROZEN` and slated for the v2.0 GameData rebuild. The dual "Friend"/"Coach" AI agents described later in this kit are obsolete — coach flows now live in the Priaxis Claude Code plugin (`/coach`, `/review`, `/plan`) and connect via the MCP bridge. Users get a **rewards board** for cashing in earned-from-tasks rewards, and rich review prompts help them reflect at every period level.

The app is **bilingual (zh ↔ en)** at the design-system level — every
string in the source tree appears as `{ zh, en }` pairs. Both languages
are first-class.

> **Origin:** imported from the *Priaxis Design System* kit (2026-05-03).
> The kit's `colors_and_type.css`, `assets/`, `preview/*.html` previews,
> and `ui_kits/web/Priaxis Web App.html` mockup live outside the repo
> in `.design-import/` (gitignored). This document is the canonical
> in-repo reference; update it here when the visual system shifts.

### Sources

- **Codebase:** React 19 + TypeScript + Vite + styled-components +
  Zustand + react-router. Theme tokens live in
  [`src/styles/theme.ts`](../../src/styles/theme.ts). Translations in
  [`src/lib/i18n/translations.ts`](../../src/lib/i18n/translations.ts).
- **Provided assets** (already wired up in the codebase):
  pixel-art farmer character (`public/assets/sprites/farmer-character.png`,
  used by `src/components/PixelProgressBar.tsx`),
  rainbow progress blocks (`public/assets/sprites/progress-blocks.png`),
  "great" expression cat (`src/assets/great.jpeg`, used by the pomodoro
  completion view), app logos and favicon.

---

## Index

| File / folder | What's there |
|---|---|
| `README.md` | This file — context + content + visual + iconography guides. |
| `SKILL.md` | Skill manifest for Claude Code / Agent Skills. |
| `colors_and_type.css` | Source-of-truth CSS variables for color, type, spacing, radius. Ships all 4 themes. |
| `assets/` | Logos, character art, progress blocks, brand cat, app icons. |
| `fonts/` | (Empty — fonts load from Google Fonts; see *Type* below.) |
| `preview/` | Small HTML cards that render in the Design System tab. |
| `ui_kits/web/Priaxis Web App.html` | High-fidelity recreation of the web app's Daily view — shell, sidebar, stats, quests, focus timer, habits, AI coach, rewards. |

---

## Content Fundamentals

Priaxis copy is **bilingual, warm, slightly poetic, and game-flavored**.
Both Chinese (default) and English read like a calm but encouraging coach
talking to one user — never a generic SaaS dashboard. Specifics:

- **Voice: second-person, present, lightly metaphorical.** "Pick one Q1
  task to start now." "Start your adventure!" "It takes 21 days to form
  a habit. Consistency is key." Reads as *you and me*, not corporate.
- **Game vocabulary is load-bearing**, not decorative. Every domain noun
  has both a "real" name and a game name and the game name wins:
  - Long-term goal = **Season** (主线 / 主线故事)
  - Multi-task project = **Quest / 副本** (literally "instance dungeon")
  - Atomic to-do = **Task** (任务)
  - Habit (covers daily and non-daily cadences post-v22) = **Habit / 习惯打卡**
  - Reward = **奖励** (cash-in flow uses **兑换** = "redeem")
  - Focus = **🍅 番茄钟** (pomodoro)

  > The earlier **Chapter / 篇章** mid-arc between Season and Quest was flattened out of the live data model in May 2026 and is no longer part of the vocabulary.
  - Reflection = **复盘 / Review**
- **Tone is encouraging, not toxic-positive.** The app respects pauses
  ("On track" / "时间充裕"), warns gently ("Due within 3 days" / "3天内
  到期"), and celebrates briefly ("Session Complete!" / "番茄钟完成！").
  Every label that could be punitive is softened — "Finish Early"
  instead of "Quit", "Done for now" instead of "Abandon".
- **Casing: Title Case for navigation labels and CTAs**, Sentence case
  for body text and tooltips. Chinese has no casing distinction; the
  Chinese strings tend to use 4-character idioms or short phrases.
- **Punctuation:** `!` is reserved for genuine celebrations. `？` /
  `?` only on confirm dialogs ("Are you sure? This action cannot be
  undone."). Em-dashes are rare — short clauses preferred.
- **Numbers + units:** "5m", "21 days", "Q1", "Week 14", "Level 5".
  Numerals always, never "five days".
- **Emoji are heavily used** in the source as **inline category markers**
  in tab labels and CTAs — see *Iconography* below for the rules.
- **Specific examples** (en / zh) lifted from the codebase:
  - `'pomodoro.complete.message'`: *"You stayed focused. What's next?"*
    / *"你已经专注完成一轮，接下来做什么？"*
  - `'season.empty_all'`: *"No seasons yet. Start your adventure!"*
    / *"还没有开启任何主线，开始你的冒险吧！"*
  - `'pomodoro.break_end.empty'`: *"No Q1 tasks right now. Keep the
    momentum with your current task."*
  - `'recurring.habit_empty_desc'`: *"It takes 21 days to form a habit.
    Consistency is key."*
  - `'cmd.subtitle'`: *"Unified view: Season → Quest → Task"* (post-flatten)
- **What Priaxis is *not*:** punchy/SaaS ("🚀 Ship it!"), childishly
  motivational ("You got this 💪"), corporate ("Drive accountability
  across your goal portfolio"), or terse-and-cool ("Plan. Execute.
  Review."). It's a quietly enthusiastic adult.

---

## Visual Foundations

### Color

Priaxis ships **four full themes** out of the box — one light, three
dark. **Solarized Light is the default** and is what most users see.
The full token set is in `colors_and_type.css` and `theme.ts`.

| Theme | Primary BG | Vibe |
|---|---|---|
| **Solarized Light** *(default)* | `#fdf6e3` parchment | Warm, library-cosy, ink on cream |
| **Solarized Dark** | `#002b36` deep teal | Quiet midnight, low-contrast |
| **Tomorrow Night Blue** | `#002451` royal blue | High-contrast, soft pastels |
| **VS Code Dark** | `#1e1e1e` neutral | Minimal, IDE-flavored |

Notable color decisions:
- The default surface is a **subtle 135° gradient** (`#fdf6e3 → #eee8d5
  → #fdf6e3`), not a flat color — this gives the app its parchment
  feel. Cards use semi-transparent overlays on top.
- The codebase tokenises a violet under the name **`accent.purple`**
  (`#6c71c4` light, `#8287d9` dark). It's used for **labels, focus
  rings, and active-tab fills** — not as the primary CTA.
- **Primary CTA is a `135°` gradient** from `accent.blue` →
  `accent.secondary` (cyan). This gradient is *the* button.
- **Season categories** (Career / Explore / Connect / Finance) get
  their own bright modern palette (orange / purple / pink / blue),
  which stays the same across themes — they're identity colors, not
  surface colors.

### Type

- **Display: `Cinzel`** — caps-only Roman serif used for the wordmark,
  hero numerals, and section title slabs. Always uppercase, +0.04em
  tracking. Limit yourself to ≤8 words at a time; Cinzel is dense.
- **Body / UI: `Fraunces` (variable)** — a humanist serif. This is
  used for *every* body string, button label, form input, modal copy,
  etc. Yes — buttons are serif. Lean into it.
- **Mono: `JetBrains Mono`** — for keyboard shortcuts, code blocks,
  AI tool calls in the chat panel.
- Both Cinzel and Fraunces ship via Google Fonts (linked from the live
  app's `index.html`). `colors_and_type.css` `@import`s them.
- **Type scale** is conservative: `0.75 / 0.875 / 1 / 1.125 / 1.25 /
  1.5 / 2rem`. The largest body H1 is 2rem; hero numerals can go larger
  via Cinzel display.
- **Weights actually used:** 400, 500, 600, 700.

### Spacing, radii, density

- **Spacing scale:** `4 / 8 / 16 / 24 / 32 / 48`px — straight 8-pt grid.
- **Radii:** `4 / 8 / 12 / 20 / full`. Cards almost always use `12px`
  (`--radius-lg`); buttons use `8px` (md) or `10px` (lg). Pills use
  `--radius-full`. Sharp 2-4px corners are reserved for **pixel-art
  framing** (rainbow progress blocks).
- **Borders:** 1px, semi-transparent ink (`rgba(88,110,117,0.3)`).
  Borders are the primary card outline — the design rarely uses heavy
  shadows for separation. **Filter badges** use 1px borders that match
  the badge color at full saturation but with a 15% bg fill.

### Backgrounds, imagery, motifs

- **No full-bleed photography.** Backgrounds are flat or 2-stop linear
  gradients only. Real imagery is reserved for the app icon.
- **Pixel art is the secondary visual vocabulary.** A **farmer
  character** (3-pose sprite sheet) and **rainbow progress blocks**
  appear as celebration / progress affordances. Pixel art always
  renders with `image-rendering: pixelated` — never smoothed.
- **Hand-drawn / illustrated feel only in the app icon.** The icon is
  a sketched, gold-outlined Earth with a sprouting sapling and a
  HUD-style frame ("LEVEL 5: EVOLVING"). It is **not** repeated
  through the rest of the UI.
- **No textures, no grain, no patterns.** Surfaces are clean
  gradients + transparent cards.

### Animation

- **Default transition: `0.2s ease`** (most components) or `0.3s ease`
  (modals / theme swaps). `0.15s ease` for interactive feedback.
- **Modal entrance: `fadeIn` overlay (200ms) + `slideIn` content
  (300ms)** — content rises 50px and scales from 95% → 100%.
- **Button hover: `translateY(-2px)` + colored shadow** matching the
  variant. Press: `scale(0.98)`.
- **Active tab in sidebar: `translateX(10px)`** + soft border-shadow —
  the tab "pulls out of the binder."
- **No bounce, no spring, no lottie.** Movement is small and quick —
  ≤4px translates, ≤2% scales, never longer than 500ms.

### Hover, focus, press

- **Hover (cards/buttons):** lift 2px + add shadow (`shadows.lg`).
- **Hover (filter chips/tabs):** brighter background, no transform.
- **Focus (inputs):** border swaps to `accent.purple`, plus a 3px
  `rgba(108,113,196,0.1)` halo.
- **Press:** `scale(0.98)`. Disabled = `opacity: 0.5`, no transform.

### Cards, modals, layout

- **Cards** are `12px` radius, `1px` ink border, semi-transparent
  parchment fill, no shadow at rest. They get shadow only when
  hovered/clickable.
- **Modals** have **`backdrop-filter: blur(4px)`** + a 60% ink
  overlay — one of the few uses of blur in the system.
- **Layout** is sidebar-on-left + content. The sidebar is **56px wide**
  and uses **vertical-rl text** so labels run top-to-bottom (CJK)
  or bottom-to-top (Latin). Each tab is a "file folder stub" with an
  emoji on top. Active tab translates 10px right and gets a shadow.
- **Stats grids** use `repeat(auto-fit, minmax(130px, 1fr))` with
  `gap: 10px` — small, dense stat cards.

### Use of transparency + blur

- Heavy use of **`rgba(...)` semi-transparent fills** so theme
  gradients show through cards. Cards are never opaque on the canvas.
- **Blur is rare and intentional**: only the modal backdrop and
  occasionally large overlays. No glassmorphism, no frosted toolbars.

---

## Iconography

**Priaxis treats unicode emoji as a first-class icon system.** Almost
every nav tab, modal action, status pill, and CTA in the codebase uses
an emoji glyph, not a vector icon. This is *intentional* — emoji ride
the user's font stack, render on every platform, work in
`white-space: nowrap` runs, and survive Chinese/English locale swaps.

### Inventory of glyphs actually used

| Glyph | Meaning | Where |
|---|---|---|
| 💫 | Daily | nav tab |
| 📋 | Quest | nav tab |
| 📜 | Season | nav tab |
| 🎯 | Weekly | nav tab |
| 🔮 | Forecast | nav tab |
| 🎁 | Rewards | nav tab |
| 📊 | Reflection | nav tab |
| 🍅 | Pomodoro | focus session, completion toast |
| 📦 | Archive | quest card actions |
| 📤 | Unarchive | quest card actions |
| ⚙️ | Recurring tasks | recurring tab |
| 📋 | Habit tracker | recurring tab |
| 📊 | Heatmap | recurring tab |
| ◀ ▶ | Pagination | weekly nav |
| ✨ | Create / new | "New Recurring Task" |
| ➕ | Add | "Add Habit" |
| 🔄 | Continue | pomodoro complete |
| ☕ | Break | pomodoro complete |
| ✅ | Done | pomodoro complete |
| 👈 | Hint pointer | empty states |

### Rules

1. **Use emoji as inline icons in copy** (e.g. button label
   `"📦 归档"`). Don't try to recreate them as SVG.
2. **No third-party icon library.** No Lucide, no Heroicons, no
   Material Icons in the codebase. If you genuinely need a vector
   icon for a domain we don't have an emoji for (e.g. drag handles,
   a settings cog at small size), use **Lucide** at stroke-width 1.5
   and CDN-load it — *flagged substitution*.
3. **Pixel art** (farmer + progress blocks in `assets/`) is the
   exception — those are PNGs, rendered at integer scales with
   `image-rendering: pixelated`.
4. **The wordmark `YOLO`** uses Cinzel-style display caps in gold
   (`#b58900`-ish). The app icon Earth + sapling motif appears only
   on launch / favicon — never repeated as an in-app illustration.

### Emoji are part of the brand

Don't apologize for them. Don't strip them out for "professionalism."
A Priaxis CTA is *literally* `'📦 Archive'`, and stripping the box
strips the warmth.

---

## Quick start for designers / agents

1. **Pull tokens** from `colors_and_type.css`. Wrap your design in a
   `<div data-theme="...">` to switch palettes.
2. **Use `var(--font-body)` everywhere.** Don't reach for sans-serif.
3. **Use the gradient primary button** (`var(--button-primary-bg)`)
   for the single most important CTA per surface.
4. **Use `accent.purple` for labels, focus rings, and the active
   nav state** — not as the main brand color.
5. **Embrace the game vocabulary**: Season / Quest / Task.
6. **Lead with emoji, lean on serif, keep it warm.**

---

## Caveats / TODOs

- We currently load Cinzel + Fraunces from Google Fonts. If
  pixel-perfect offline rendering is required, ship the WOFF2s into
  `fonts/` and update `colors_and_type.css`.
- The codebase uses **styled-components**; the UI kit here uses
  inline-style React for portability. Visual fidelity is preserved;
  prop API is *not* a 1:1 copy.
- The app's full feature set (KG view, Forecast tab, Reflection 4-pane period switcher, calendar heatmap) is not all recreated in the UI kit yet — only the most representative screens. The kit's "AI Coach panel" and "spaced repetition cards" predate the v1.0 reality-model pivot: in-app coach moved to the Priaxis Claude Code plugin, and spaced-repetition was removed.
