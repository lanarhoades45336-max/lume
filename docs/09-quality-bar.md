# 09 — Quality Bar

Every claim below is measured by a command in this repository. A claim without a measurement is not
part of the bar. The last full run was on 2026-12-21 against the local stack (Node 22, Postgres 17,
Redis 7, FFmpeg 7, headless Chromium for the visual pass).

## Performance

| Metric | Budget | Last measured | How it is measured |
|---|---|---|---|
| Feed HTML (server render, 7 posts) | < 120 KB | 44,524 B (43.5 KB) | `curl -s localhost:12000/ \| wc -c` |
| Feed TTFB (server render) | < 300 ms | 15 ms | `curl -w '%{time_starttransfer}'` |
| `GET /v1/feed?limit=20` average | < 120 ms | 4.4 ms | `tools/verify.mjs` timing loop |
| 6 s 720p clip → HLS ready | < 15 s | 3.0 s | `tools/verify.mjs` polls the media record |
| HLS ladder | ≥ 3 renditions | 720p, 540p, 360p | master playlist parse |
| Upload part size | 5 MiB | 5,242,880 B | `POST /v1/media/uploads` response |

## Accessibility (WCAG 2.2 AA)

| Requirement | Implementation | Check |
|---|---|---|
| Contrast ≥ 4.5:1 for text | semantic tokens, both schemes | `pnpm contrast:check` — 10 text pairs, lowest 6.69:1 |
| Contrast ≥ 3:1 for UI | borders, focus ring, accents | same command — lowest 4.04:1 |
| Focus visible | global `:focus-visible` ring using `--color-focus-ring` | keyboard tab through feed |
| Labels | every input has a `<label>` or `aria-label` | `pnpm lint` (`a11y` rules) |
| Buttons declare a type | every `<button>` has `type` | `pnpm lint` (`useButtonType`) |
| Decorative icons hidden | `aria-hidden` + `focusable="false"` | `pnpm lint` (`noSvgWithoutTitle`) |
| Reduced motion | `prefers-reduced-motion` disables transitions | devtools emulation |
| Media controls | native `<video controls>` with `aria-label` per clip | screen reader pass |
| Language | `<html lang="en">` | DOM inspection |

Known gap: the media pipeline does not emit caption tracks, so the video element carries a
documented suppression of `useMediaCaption`. Captions and alt text are a v1.5 item.

## Correctness

| Behaviour | Assertion | Result |
|---|---|---|
| Chronological feed | `createdAt` strictly non-increasing across pages | pass |
| Like idempotency | `POST` then `DELETE` returns to zero | pass (1 → 0) |
| Upload resumability | re-PUT of a part with the same index succeeds | pass |
| Media state machine | `uploading → processing → ready` (or `failed`), never backwards | pass |
| HLS completeness | master has ≥ 3 variants; each variant ends with `#EXT-X-ENDLIST` | pass (3/3) |
| Metadata preserved | width, height and duration survive transcoding | pass (1280×720, 6000 ms) |
| Auth boundary | private routes reject anonymous callers | pass (401) |
| Invalid identifiers | non-UUID ids return 404, never 500 | pass |

## Polish

- Every list surface has an empty state with a next action.
- Every mutation shows a pending label that does not change the button width.
- Errors are sentences, not codes; codes live in the response body for tooling.
- Media boxes reserve space from the asset dimensions, so images do not shift the layout.
- Dark and light schemes both render every screen (verified with the browser's color scheme
  emulation).

## Design-system parity

`pnpm tokens:check` regenerates CSS, TS, Swift and Kotlin and fails if any file differs. Last run:
128 tokens → four platforms, plus 13 icon sizes, a favicon and a wordmark. The check covers colors,
type scale, space, radius, elevation and motion, so a token edit cannot land without all four
platforms updating together.

## Test suite

| Layer | Command | Tests |
|---|---|---|
| Shared domain | `pnpm --filter @lume/shared test` | 36 — hashtags, captions, cursors, schemas |
| API | `pnpm --filter @lume/api test` | 6 — error envelope, validation mapping, storage URLs |
| Storage | `pnpm --filter @lume/storage test` | 6 — fs driver write/read/list/multipart |
| Workers | `pnpm --filter @lume/workers test` | 5 — rendition ladder, master playlist, storyboard VTT |
| API client | `pnpm --filter @lume/api-client test` | 3 — error mapping, JSON handling |
| Web | `pnpm --filter @lume/web test` | 3 — compact counts, relative time, duration |
| Motion | `pnpm --filter @lume/motion test` | 4 — spring sampling, endpoint |
| End to end | `pnpm verify` | 35 checks: register → upload → HLS → post → feed → like → comment → search → web proxy → cleanup |

Totals: 63 unit tests, 35 end-to-end checks, 10 typecheck tasks, 0 lint errors.

## Definition of done for a change

1. `pnpm typecheck` passes (all 10 workspaces).
2. `pnpm test` passes.
3. `pnpm lint` passes.
4. `pnpm tokens:check` passes if a token changed.
5. `pnpm verify` passes if the API, worker, or media path changed.
6. The relevant document in `docs/` is updated in the same commit.
