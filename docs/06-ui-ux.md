# 06 · UI / UX

Screen-level layouts, states and wireframes (including Phase 6 interview, scorecard and review) are in [design/frontend-design.md](design/frontend-design.md). This doc stays the source for principles, tokens, type, icons and the accessibility baseline.

## Design principles

1. **The board is the product.** Chrome stays quiet. The canvas and its live state carry the attention.
2. **Every state explains itself.** Colour is never the only signal: a red node always has a number and a sentence.
3. **Voice-first, keyboard-complete.** Anything you can say has a fast-path or a shortcut; nothing requires the mouse.
4. **Show causality.** After a command, highlight exactly what changed, and show how long it took.
5. **Precise, not playful.** An engineering instrument, not a generic AI dashboard (no gradients-for-the-sake-of-it, no sparkle emoji everywhere).

## Design system

Decided on 2026-10-01 with the **design-system-decision** skill. Tokens live in `frontend/src/app/globals.css`; components use semantic names only.

### Why it looks like this

| Question | Answer → decision |
|----------|-------------------|
| Who | Engineers and interview-prep students at a laptop, often screen-recorded → high contrast, legible numbers at 1080p |
| What matters most | The *state* of the system and its numbers → colour is reserved for state; numbers in mono with tabular figures |
| Mood | Friendly and crafted, not a dashboard → a collage of torn paper under a wide sky, a warm off-white page, near-black ink, a book serif for headings and a quiet grotesque for everything else (redesign, 2026-12) |
| What should be memorable | The graph is the product → the logo is an "A" drawn as a three-node graph; the health ramp is the colour story |

### Brand

- **Mark:** the letter A as a tiny architecture graph: an apex node and two base nodes joined by edges, with the crossbar as a third edge. The apex is the primary colour (the component that's "listening"); the rest is ink. Source: `frontend/src/components/brand/LogoMark.tsx`, `frontend/src/app/icon.svg` (adapts to dark mode), `frontend/public/brand/logo-mark-{light,dark}.svg`.
- **Wordmark:** "Archie" in the UI sans at 600 next to the mark.
- **Social card / icons:** `opengraph-image.jpg` (1200×630, the home hero in light; retake it when the hero changes), `apple-icon.tsx` (180×180), `manifest.ts`.

### Themes

Light is the default for everyone, whatever the system setting. The switch in the site header (`ThemeSwitch.tsx`) sets `data-theme="dark"` on `<html>` and stores one word, `archie.theme`, in local storage. That attribute is the only mechanism: tokens, the hero art, the board canvas (`useTheme`) and the style guide all read it. A small inline script in `layout.tsx` applies a stored `dark` before first paint. Any other stored value, or blocked storage, means light (`frontend/src/lib/theme.ts`).

### Colour roles

| Token | Light | Dark | Use |
|-------|-------|------|-----|
| `--color-background` | `#fcf9f7` | `#0e1530` | page and canvas (dominant, ~60%) |
| `--color-surface` / `-sunken` | `#ffffff` / `#f4efeb` | `#161f40` / `#1e2950` | cards, panels, footer, icon wells |
| `--color-text-primary` / `-secondary` / `-muted` | `#030302` / `#54504c` / `#67625d` | `#f6f0e6` / `#bbc1d8` / `#9ca5c4` | text hierarchy |
| `--color-border-subtle` / `-default` / `-strong` | `#ebe5e0` / `#dad3cd` / `#a59e97` | `#26315a` / `#34406e` / `#5f6c9a` | structure |
| `--color-primary` (+ subtle, focus) | `#2458b8` | `#93b8ff` | blue as text: links, focus, the pen loop, the mic. **Never** used for state |
| `--color-primary-fill` (+ hover, foreground) | `#030302` / `#333330` | `#f6f0e6` / `#ffffff` | solid buttons: ink with white text; at night, warm white with navy text |
| `--color-state-healthy` | `#1e7a58` | `#41c493` | ρ < 0.7 |
| `--color-state-warm` | `#925b00` | `#e5ac3e` | 0.7 ≤ ρ < 0.9 |
| `--color-state-hot` | `#ab4716` | `#f28a4e` | 0.9 ≤ ρ < 1 |
| `--color-state-saturated` | `#c0283a` | `#ff707b` | ρ ≥ 1, failing traffic |
| `--color-state-down` | `#67625d` | `#9ca5c4` | failed component |

**Materials.** `--glass-fill` and `--glass-fill-strong` (menus, toasts) are translucent fills used with `--glass-blur` (`saturate(180%) blur(20px)`) and `--shadow-glass` (a specular top edge and a hairline rim). They fall back to the opaque surface without `backdrop-filter` or with `prefers-reduced-transparency`. Glass is only for chrome that floats over content. The site header is a 52px translucent pill (`--pill-fill`, `--shadow-pill`) floating 32px from the top. A thin hand-drawn pen loop (`--color-primary`) circles the current page's link, is drawn around another link on hover, and appears at once on keyboard focus or with reduced motion. On phones the links move into a menu under the pill.

**The hero.** A rounded card holding a sky, two clouds, Archie's name as a hairline outline and five torn sheets of paper. The art is original and generated procedurally, one WebP per layer and theme (`frontend/public/home/paper-*.webp`; a single composite on phones). Only the current theme's files are downloaded.

Every text-bearing role (including all state colours, which colour ρ values and "fail" labels) is **≥ 4.5:1** on background, surface and sunken in both themes (computed with the WCAG formula; lowest is light `healthy` on sunken, above 4.5:1). Warm and hot were darkened slightly in the redesign to clear the light sunken and accent-subtle surfaces. State is never shown by colour alone: each node also has a text status (`ρ 1.40`, `down`, `idle`), a utilization bar and an aria-label.

### Typography

- **Source Serif 4** (400, with its true italic for one word) for marketing and page headings only, at optical size 32 (`--serif-opsz`) so large text stays sturdy, tracked −0.03em. **Schibsted Grotesk** for all UI. Both are SIL OFL 1.1, self-hosted by `next/font`. **SF Mono** from the system for numbers, ids and latency, with **Geist Mono** elsewhere.
- Scale in use: 11 (node load) · 12 (captions) · 13 (panel headings: sentence case, semibold, primary ink; no forced uppercase) · 14 (body small) · 16 (body, inputs) · 17–19 (lede, `clamp`) · 36–46 (section titles, `clamp`) · 40–60 (page titles, `clamp`) · 44 / 58 / 66 (home headline).
- Tabular numerals for every metric.

### Icons

- **Phosphor** (regular; bold for 12 px badges), from `@phosphor-icons/react/dist/ssr` so server and client components share one set. Sizes 12 (inline badge) · 14 · 16 (buttons) · 18 (node kinds, mic). The AI badge is `Cloud` (where the command ran), paired with `Lightning` for local; no sparkles.
- One icon per component kind (`frontend/src/components/icons/KindIcon.tsx`): client `Users`, CDN `Globe`, LB `ArrowsSplit`, gateway `Door`, service `HardDrives`, worker `Gear`, cache `Memory`, SQL `Database`, NoSQL `Stack`, queue `Queue`, object storage `Archive`, search `MagnifyingGlass`, external `Plug`.
- No emoji anywhere in the UI. Decorative icons are `aria-hidden`; icon-only buttons have `aria-label`.

### Node cards and logos

Every component is a paper folder, 184×104: a coloured back sheet shows at the top, and a paler front flap with a curved tab carries the name (two lines before it truncates), its details, `×N`, the load and the status word. The type sits in a small label above the top left corner. Each kind belongs to a family, and the family picks the paper (`simulator/src/graph/family.ts`, shared by the board and the SVG/PNG export).

| Family | Kinds | Paper | Type label text |
|--------|-------|-------|-----------------|
| users | client | grey | `--color-family-users` |
| edge | cdn, lb, gateway | purple | `--color-family-edge` |
| compute | service, worker | blue | `--color-family-compute` |
| data | sql, nosql, cache, search, objectstore | green | `--color-family-data` |
| async | queue | lemon yellow | `--color-family-async` |
| outside | external | off-white, dotted outline | `--color-family-outside` |

- **Red and amber are never paper.** Red means overloaded or failing and amber means busy. State only changes the outline, the ring and the flap: busy has an amber outline and chip; overloaded has a thick red outline with a ring, a red number, a red chip and a pale red flap; down is grey and dashed; idle is paler. The status word is always written out.
- Two or more instances show one extra sheet behind the folder, ten or more show two.
- Text is ≥ 4.5:1 on every paper in both themes. The paper colours are `--collage-*` properties on `.node` in `board.module.css`; the export repeats the light ones.
- The change pulse is a ring around the folder; with reduced motion it's a static outline.
- When the graph runs top to bottom, arrows land right of the type label and the SPOF badge moves below the card.
- **Brand logos.** A node shows a monochrome brand mark only when its **label names the product** and its kind can be that product (`frontend/src/components/icons/brands.ts`): "Redis" on a cache, "Kafka" on a queue, "Stripe" on an external API. The board never claims a technology the user didn't name, and the simulator still models the generic kind. Marks come from [simple-icons](https://simpleicons.org) (CC0); trademarks belong to their owners and are used only to identify the product. AWS marks aren't in simple-icons, so AWS products keep the kind glyph. The paths are a lazy chunk (outside the NFR-015 budget); the kind glyph shows until they load.

### Shape and spacing

4 px spacing base · radius `--radius-sm` 8 / `--radius-md` 10 (inputs, menus) / `--radius-button` 12 (buttons, as on apple.com) / `--radius-lg` 18 (panels) · elevation `--shadow-raised` (cards) and `--shadow-overlay` (toasts, callouts) · touch targets ≥ 44 px on Home actions.

### Audit (2026-10-03, Phase 5)

Checked the shipped CSS against this section. Drift found and fixed:

| Drift | Fix |
|-------|-----|
| Node cards and the bottleneck callout used raw `rgb()` shadows that ignored dark mode | Now `--shadow-raised` / `--shadow-overlay` |
| Focus rings mixed `--color-primary` and `--color-focus` (same value today, but two names for one role) | Every focus ring uses `--color-focus` |
| This doc said the change pulse is 600 ms and the focus token is `--accent` | Corrected to the shipped 900 ms and `--color-focus` |

Guarded by `tests/contracts/design-tokens.test.ts`: no raw colour literals in any `*.module.css`, and every `var(--color-*)` a module uses is defined in `globals.css`. The only hex values outside `globals.css` are in places CSS variables can't reach (`icon.svg`, `opengraph-image.tsx`, `site.ts` for the manifest), and they copy the token values.

## Layout

```
┌───────────────────────────────────────────────────────────────┐
│ ◂ Archie   Board name ✎          [Review] [Share] [Export ▾]  │  top bar 48px
├──────────────────────────────────────────────┬────────────────┤
│                                              │ Metrics        │  side panel 320px
│              CANVAS                          │ ─────────────  │  (tabs: Metrics ·
│                                              │ Inspector /    │   Inspector · Log ·
│                                              │ Interviewer    │   Interview)
├──────────────────────────────────────────────┴────────────────┤
│ [mic] [ Describe or change your system…  ]  local · 4 ms  [Hands-free] │  command bar 64px
└───────────────────────────────────────────────────────────────┘
```

**Mobile (< 768 px, or a landscape phone under 500 px tall):** canvas full screen, side panel becomes a draggable bottom sheet (peek shows the bottleneck), command bar pinned above the safe area. The bottleneck callout on the canvas is hidden there (the peek names it). **Portrait screens under 1280 px** lay the graph out top to bottom, and phone fit keeps zoom ≥ 0.6 so a 17 px node name renders ≥ 10 px.

## Components

| Component | States / notes |
|-----------|----------------|
| **Node card** | folder in the family's colour (see Node cards and logos) · type label · kind glyph or brand logo · name · `×N` · ρ and status word · ρ bar · status colour on the outline · ✕ when down · pulse (900 ms) when changed · selected ring |
| **Traffic edge** | smooth curve with an arrowhead · value in a pill, failing share on its own red line · particle density ∝ log(rps); error particles in `--state-saturated`; dashed for `async`; dotted for `replication` |
| **Command bar** | idle · dictating (text changing) · hands-free countdown ring · thinking (shimmer) · result badge |
| **Clarify chips** | appear above the command bar; number keys `1`–`4` select |
| **Confirm dialog** | names the count of affected nodes; destructive button on the right |
| **Bottleneck callout** | anchored above the node (React Flow `NodeToolbar`), shows the full explanation with the formula; click-through so it never blocks the canvas; × hides it |
| **Metrics panel** | workload, success %, throughput, cost, p50/p95/p99 (read/write), blast radius while something is down, bottleneck, notes |
| **Inspector** (FR-016) | opens when one node is selected. Header: kind icon, label, up/down, Fail/Recover. Fields: only the kind's catalog `allowedProps` (hit rate as %); commit on Enter or blur, Escape reverts; bounds come from the op schema, and a rejected edit shows the op engine's message plus the allowed range under the field. Live ρ / in / out / mean and the explanation. Connections with traffic class and Disconnect. Every edit is one op batch (`source: "inspector"`) with the usual Undo toast |
| **Bottom sheet** (phones) | peek 88 px (bottleneck line, or success % when nothing is hot) · half · full. The handle is a button (tap cycles, Escape collapses) and is draggable; only the handle takes pointer events. Selecting a node opens it on the Inspector. Publishes `--sheet-height` so toasts stack above it |
| **Mic button** (FR-062) | shown only where the Web Speech API exists; `aria-pressed`; interim text streams into the bar, the final result submits; stops on Escape, Enter, submit or tab hide; errors name Wispr Flow as the main path |
| **Access-code dialog** | native `<dialog>` on 401 `ACCESS_CODE_REQUIRED`; code kept in sessionStorage only after it works; wrong code → inline error; 429 → countdown |
| **Answer card** | slides above the command bar; node chips highlight on hover |
| **Chat panel** | last side-panel tab. Every message (typed, spoken, chat box or clarify choice) and Archie's reply, saved with the board; each reply says how it was handled (local, AI change, answer, question, confirm, no change, not done). Replies that point at components highlight them on hover or focus. The composer sticks to the bottom and runs the same fast path → AI pipeline as the command bar. Clear asks first. Docs: [12 · Conversation memory](12-ai-architecture.md), [17 · Chat](17-database.md) |
| **Toast** | message + optional `Undo` (10 s) |
| **Interview panel** | problem card · SLO checklist (computed, live) · interviewer question with provenance (AI / from the problem / offline) and node chips · read-aloud toggle · answer box · Next question · transcript. Spec: [design §5.2–5.5](design/frontend-design.md) |
| **Scorecard** | overall (mean, computed in code) · computed checks · rubric meters with evidence (unsupported → "not enough evidence") · summary · Copy as Markdown. Spec: [design §5.6](design/frontend-design.md) |
| **Review panel** | rule findings at once, AI findings when available (marked) · severity label + icon + left border · Apply fix (validated, undoable, "review fix") → Resolved + Undo. Spec: [design §5.7](design/frontend-design.md) |
| **SPOF badge** | pill "SPOF" in the saturated token beside the type label, never over the name; aria-label "single point of failure" |

## Motion

- Layout transitions 250 ms ease-out; node enter scale 0.96 → 1.
- Particles run at most 60 per edge, paused when the tab is hidden.
- `prefers-reduced-motion`: no particles (static thickness ∝ rps instead), no pulse (outline flash only), instant layout (NFR-014).
- **Home page (scroll-scrubbed, `features/home/Motion.tsx`).** The scroll position is the timeline: each animated element gets a `--p` from 0 to 1 and CSS maps it to transforms and colours, so stopping the scroll freezes the animation. The three spoken commands light up word by word (muted → ink, so every frame keeps AA contrast; screen readers get the sentence once), and sections fade, lift and un-blur once on entry. In the hero the paper settles by 18px once and the clouds drift slowly. No scroll-jacking: native scrolling, one passive listener per element batched into `requestAnimationFrame`, only while near the viewport. Without scripting or with reduced motion everything renders in its final state.

## Empty, loading and error states

| Where | Empty | Loading | Error |
|-------|-------|---------|-------|
| Board | hint + 3 example sentences | shimmer ghost on canvas during AI | toast + keep board |
| Metrics | "Set a workload: *send 10k rps*" | — | warnings list |
| Home recent | "No boards yet. Start with a template." | skeleton rows | IndexedDB banner |
| Evals | "No results yet. Run `npm run eval`." | — | — |

## Voice UX specifics

- Never steal focus from the command bar after a command, so the next dictation lands in the right place.
- Echo the interpreted command in the toast ("Scaled api to 5 replicas"), so the user can catch mis-hearings.
- Hands-free never auto-submits text shorter than 2 words.
- Clarify options are short and sayable ("orders" not "orders-db-primary-1").

## Accessibility

- All actions reachable by keyboard; visible focus rings (`--color-focus`, 2 px solid, 2 px offset).
- Canvas nodes are focusable (`Tab` cycles, `Enter` selects) with a visible ring (React Flow's own CSS removes it; `globals.css` restores it). A keyboard selection moves focus to the Inspector heading; `Escape` returns it to the node. A mouse selection doesn't steal focus.
- `aria-live="polite"` on toasts, answers and the bottleneck callout; errors (AI failures, mic errors, field errors) are `role="alert"`.
- Status conveyed by text + icon + colour. Contrast AA everywhere (NFR-012).
- Labels on every input; the mic button has an `aria-pressed` state.
- **Measured (2026-10-03):** axe (WCAG 2.2 A/AA) reports 0 serious or critical violations across Home, the empty board, the three-tier board, the Inspector, clarify chips, the answer card, and the confirm and access-code dialogs, in light and dark, on desktop and Pixel 7 (`tests/e2e/a11y.spec.ts`).

## Responsive behaviour

| Width | Behaviour |
|-------|-----------|
| ≥ 1280 | panel open by default |
| 768–1279 | panel collapsible (default open) |
| < 768 | bottom sheet; replay controls simplified. The ⋯ menu for top-bar actions arrives with those actions (Phase 6); today the bar only holds rename, undo and redo, which fit at 360 px |
