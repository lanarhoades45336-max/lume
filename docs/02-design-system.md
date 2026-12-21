# 02 — Design System

## Single source

`packages/design-tokens/tokens/*.json` (DTCG format) is the only place where a visual value is
written. `node packages/design-tokens/scripts/build.mjs` compiles it into:

| Output | Consumer |
|---|---|
| `dist/web/tokens.css` | Web (`@lume/design-tokens/css`) — CSS custom properties |
| `dist/ts/tokens.ts` | TypeScript (tests, tooling, future docs site) |
| `dist/ios/LumeTokens.swift` | SwiftUI (`LumeColor`, `LumeSpace`, `LumeRadius`, `LumeTypeScale`) |
| `dist/android/Theme.kt` | Compose (`run.lume.design`) |
| `dist/manifest.json` | Token index and build hash |

`pnpm tokens:check` fails if the committed outputs differ from the JSON source, so drift is a CI
error rather than a review comment.

App-level aliases (`apps/web/app/globals.css`, `apps/ios/Lume/Design/Tokens.swift`,
`apps/android/.../design/Tokens.kt`) only *rename* semantic tokens; they never introduce a color or
a spacing value of their own.

## Foundations

### Color

Two palettes: `ink` (neutral, 12 steps) and `ember`/`halo` (accent). Semantic colors map palette
steps per scheme: `bg`, `surface`, `surface-raised`, `surface-overlay`, `border`, `border-strong`,
`text-primary`, `text-secondary`, `text-tertiary`, `text-inverse`, `focus-ring`, `scrim`, `accent`,
`accent-strong`, `accent-soft`, `highlight`, `success`, `danger`.

Rules:

- Text on `bg`/`surface` uses `text-primary` or `text-secondary`. Never a palette step directly.
- Accent is for actions and links only. A screen has at most one accent-filled button.
- Danger is for destructive actions and errors, never for decoration.

### Typography

Display family is a serif (Instrument Serif, Iowan fallback) used for page titles and the wordmark;
text family is Inter. Scale: `display-1`, `display-2`, `h1`–`h3`, `body-lg`, `body`, `sm`, `micro`,
each with size, line height, tracking and weight. Display sizes are fluid (`clamp`) between 360px
and 1440px.

### Space and radius

Space is a 4px-based scale (`space-0 … space-160`). Components use 8/12/16/20/24; page gutters use
32/48. Radius: `radius-6`, `radius-10`, `radius-14`, `radius-20`, `radius-28`, `full`. Cards use
`radius-20`; inputs and buttons use `radius-10` or `full`.

### Elevation

Three shadows (`elevation-1..3`) tuned for dark surfaces first, since the default scheme is dark.
Light mode uses the same tokens; the hairline border carries most of the separation.

### Motion

Durations `instant 80ms`, `fast 140ms`, `base 200ms`, `moderate 280ms`, `slow 420ms`. Easings:
`out-expo`, `in-out-quint`, `standard`. Springs are exported as linear() CSS functions and as
stiffness/damping pairs for Swift and Compose.

Hard rules:

- At most two animated properties per component (for example `opacity` + `transform`).
- No animation on scroll for text; no parallax on mobile.
- `prefers-reduced-motion: reduce` replaces springs with a 1-frame linear curve (generated).

## Component state matrix

Every interactive component implements all seven states. Missing a state is a bug, not a polish
task.

| State | Button | Input | Card | Media |
|---|---|---|---|---|
| default | accent fill, 10px/20px padding | 1px `border-strong` | `surface` + `border` | poster image |
| hover | `accent-strong` | border darkens | `elevation-2` | poster scales 1.04 |
| pressed | translateY(1px) | — | — | — |
| focus-visible | 2px `focus-ring`, 2px offset | ring 3px accent @22% | ring on card | ring on player |
| disabled | 55% opacity, no pointer | 60% opacity | — | "Processing…" label |
| loading | label swaps to progress text, width preserved | — | skeleton | progress bar |
| error | inline `form-error` below | red border + message | error notice | "Processing failed" |

## Component anatomy

### Post card

`author row (avatar 36, name, handle · time)` → `media (4:5, contain for video, cover for image)` →
`actions (like, comments)` → `caption (body, hashtags in accent)`.
The card is one link target on the grid, but the like button stops propagation.

### Composer

Drop zone (dashed `border-strong`, accent on drag) → caption textarea (max 2200) → progress bar →
`Publish`. The button is disabled until a file is chosen; during upload it reads "Working…" and the
width never changes.

### Feed shell

Sidebar 248px on ≥ 960px with brand, nav, account card. Below 960px the sidebar is replaced by a
floating bottom bar with the same four destinations. The feed column is 620px max, centered.

## Motion table

| Token | Duration | Easing | Animates | Does not animate |
|---|---|---|---|---|
| `fast` | 140ms | standard | color, border | layout |
| `base` | 200ms | standard | progress width | page transitions |
| `slow` | 420ms | out-expo | card entrance (6px rise), tile zoom | text |
| `spring-snappy` | 180ms | linear() | like heart | feed scroll |

## Accessibility baseline

- Every icon-only control has an `aria-label`.
- Focus is never removed; `:focus-visible` is styled globally.
- Text contrast ≥ 4.5:1 in both schemes (checked by `pnpm contrast:check`).
- Forms use real `<label>` elements and expose errors as text, not color alone.
- Video players expose native controls and a text label describing the clip.
