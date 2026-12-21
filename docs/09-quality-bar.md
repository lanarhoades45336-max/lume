# 09 — Quality Bar

Every claim below is measured by a command in this repository. A claim without a measurement is not
part of the bar. The last full run was on 2026-12-21 against the local stack (Node 22, Postgres 17,
Redis 7, FFmpeg 7, headless Chromium for the browser gates).

## Performance budgets

| Metric | Budget | Last measured | Command |
|---|---|---|---|
| Largest Contentful Paint (desktop, `/`) | < 2,500 ms | 211 ms | `pnpm lighthouse` (`lighthouserc.js`) |
| Largest Contentful Paint (`/explore`) | < 2,500 ms | 773 ms | `pnpm lighthouse` |
| Cumulative Layout Shift | < 0.1 | 0.00 on all four audited URLs | `pnpm lighthouse` |
| Interaction to Next Paint | < 200 ms | 16 ms real event-timing probe (Lighthouse navigation mode is not applicable) | `pnpm verify:perf` |
| Total Blocking Time | < 200 ms | 0 ms on all four audited URLs | `pnpm lighthouse` |
| Time to Interactive | < 3,500 ms | 205–815 ms | `pnpm lighthouse` |
| RAF gap p95 while scrolling | < 20 ms | 16.7 ms over 180 frames / 4,320 px (LCP 420 ms, CDP task 343.6 ms) | `pnpm verify:perf` |
| Shared web runtime (gzip) | ≤ 120 KB | 111.25 KB | `pnpm exec size-limit` |
| Feed HTML (server render, 20 posts) | < 120 KB | 75,974 B (74.2 KB) | `curl -s localhost:12000/ \| wc -c` |
| Feed TTFB (server render) | < 300 ms | 15 ms | `curl -w '%{time_starttransfer}'` |
| `GET /v1/feed?limit=20` average | < 120 ms | 4.4 ms | `tools/verify.mjs` timing loop |
| 6 s 720p clip → HLS ready | < 15 s | 3.0 s | `tools/verify.mjs` polls the media record |
| HLS ladder | ≥ 3 renditions | 720p, 540p, 360p | master playlist parse |
| Upload part size | 5 MiB | 5,242,880 B | `POST /v1/media/uploads` response |

`lighthouserc.js` asserts LCP, CLS, TBT and TTI at `error` level, so a regression fails
`pnpm lighthouse`. Lighthouse's navigation mode does not collect INP (the audit is timespan-only);
the budget stays in `lighthouserc.js` as a warning and `tools/verify-perf.mjs` enforces the same
200 ms limit with a real browser probe. `tools/verify-perf.mjs` reads CDP `Performance.getMetrics`
plus a 180-frame RAF sample taken while the page scrolls.

## Accessibility (WCAG 2.2 AA)

| Requirement | Implementation | Check |
|---|---|---|
| Zero axe-core violations on 12 routes × 2 themes | WCAG 2.1 A/AA rule set | `pnpm verify:a11y` — 24/24 clean |
| Contrast ≥ 4.5:1 for text | semantic tokens, both schemes | `pnpm contrast:check` — 10 text pairs, lowest 6.69:1 |
| Contrast ≥ 3:1 for UI | borders, focus ring, accents | same command — lowest 4.04:1 |
| Links distinguishable without color | captions and hashtags underlined | `pnpm verify:a11y` (`link-in-text-block`) |
| Accessible names include visible text | avatar links use the avatar's hidden name | `pnpm verify:a11y` (`label-content-name-mismatch`) |
| Focus visible | global `:focus-visible` ring using `--color-focus-ring` | keyboard tab through feed |
| Labels | every input has a `<label>` or `aria-label` | `pnpm lint` (`a11y` rules) |
| Buttons declare a type | every `<button>` has `type` | `pnpm lint` (`useButtonType`) |
| Decorative icons hidden | `aria-hidden` + `focusable="false"` | `pnpm lint` (`noSvgWithoutTitle`) |
| Reduced motion | `prefers-reduced-motion` disables transitions | browser emulation in `tools/verify-a11y.mjs` |
| Language | `<html lang="en">` | `pnpm verify:a11y` (`html-has-lang`) |

The 12 audited routes are `/`, `/explore`, `/notifications`, `/settings`, `/upload`, `/login`,
`/register`, `/offline`, two post detail pages and two profile pages. Each route runs once with
`colorScheme: light` and once with `colorScheme: dark`.

Known gap: the media pipeline does not emit caption tracks, so the video element carries a
documented suppression of `useMediaCaption`. Captions and alt text are a v1.5 item.

## Correctness

| Behaviour | Assertion | Command |
|---|---|---|
| Refresh-token rotation | a used token returns a new token; reuse revokes the family | `pnpm --filter @lume/api test` |
| Post idempotency | two `POST /v1/posts` with the same `Idempotency-Key` return one post | `pnpm --filter @lume/api test` |
| Rate limiting | route class returns 429 with `Retry-After` | `pnpm --filter @lume/api test` |
| Upload resumability | re-PUT of a part with the same index succeeds | `pnpm --filter @lume/api test` |
| Chronological feed | `createdAt` strictly non-increasing across pages | `tools/verify.mjs` |
| Like idempotency | `POST` then `DELETE` returns to zero | `tools/verify.mjs` (1 → 0) |
| Media state machine | `uploading → processing → ready` (or `failed`), never backwards | `tools/verify.mjs` |
| HLS completeness | master has ≥ 3 variants; each variant ends with `#EXT-X-ENDLIST` | `tools/verify.mjs` (3/3) |
| Metadata preserved | width, height and duration survive transcoding | `tools/verify.mjs` (1280×720, 6000 ms) |
| Auth boundary | private routes reject anonymous callers | `tools/verify.mjs` (401) |
| Invalid identifiers | non-UUID ids return 404, never 500 | `tools/verify.mjs` |

## Polish

| Requirement | Command |
|---|---|
| Every list surface has an empty state with a next action | `pnpm verify:a11y` (renders `/`, `/explore`, `/notifications`, `/u/:handle`) |
| Every mutation shows a pending label that does not change the button width | `pnpm verify:feed` (like pending state) and `pnpm verify:offline` (publish queue) |
| Errors are sentences, not codes; codes live in the response body for tooling | `pnpm verify` (error envelope checks) |
| Media boxes reserve space from the asset dimensions, so images do not shift the layout | `pnpm lighthouse` (CLS 0.00 on four URLs) |
| Dark and light schemes both render every screen | `pnpm verify:a11y` (24 route/theme checks) |

## Design-system parity

`pnpm tokens:check` regenerates CSS, TS, Swift and Kotlin and fails if any file differs. Last run:
128 tokens → four platforms, plus 13 icon sizes, a favicon and a wordmark. The check covers colors,
type scale, space, radius, elevation and motion, so a token edit cannot land without all four
platforms updating together.

## Test suite and coverage

| Layer | Command | Tests |
|---|---|---|
| Shared domain | `pnpm --filter @lume/shared test` | 36 — hashtags, captions, cursors, schemas |
| API | `pnpm --filter @lume/api test` | 64 — auth rotation, idempotency, rate limit, upload resume, modules |
| API coverage | `pnpm --filter @lume/api test` | 96.86% lines, 98.98% functions, 84.19% branches on `apps/api/src/modules/**` |
| Storage | `pnpm --filter @lume/storage test` | 6 — fs driver write/read/list/multipart |
| Workers | `pnpm --filter @lume/workers test` | 5 — rendition ladder, master playlist, storyboard VTT |
| API client | `pnpm --filter @lume/api-client test` | 3 — error mapping, JSON handling |
| Web | `pnpm --filter @lume/web test` | 3 — compact counts, relative time, duration |
| Motion | `pnpm --filter @lume/motion test` | 4 — spring sampling, endpoint |
| End to end | `pnpm verify` | 35 checks: register → upload → HLS → post → feed → like → comment → search → web proxy → cleanup |
| Feed | `pnpm verify:feed` | 20+ posts after scroll, one playing in viewport, zero outside, double-click like |
| Offline | `pnpm verify:offline` | IndexedDB draft, offline reload, queued publish, outbox clears |
| Accessibility | `pnpm verify:a11y` | 24 route/theme checks, zero axe violations |
| Performance | `pnpm verify:perf` | RAF p95, LCP, CLS, TBT, CDP task/script time |
| Lighthouse | `pnpm lighthouse` | four URLs, LCP/CLS/TBT/TTI assertions |
| Bundle | `pnpm exec size-limit` | shared runtime ≤ 120 KB gzip |

The API coverage thresholds live in `apps/api/vitest.config.ts` (`lines`/`functions`/`statements`
80%, `branches` 75%) and apply to `apps/api/src/modules/**`. The current run is above every
threshold.

## Definition of done for a change

1. `pnpm typecheck` passes (all 10 workspaces).
2. `pnpm test` passes, including API coverage thresholds.
3. `pnpm lint` passes with no `apps/api` ignores.
4. `pnpm tokens:check` passes if a token changed.
5. `pnpm verify` passes if the API, worker, or media path changed.
6. `pnpm verify:a11y` and `pnpm verify:perf` pass if a UI surface changed.
7. `pnpm lighthouse` and `pnpm exec size-limit` pass if the web bundle changed.
8. The relevant document in `docs/` is updated in the same commit.
