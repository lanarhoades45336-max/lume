# Lume

A public photo and video network: one design system, five runnable surfaces, and a real FFmpeg →
HLS media pipeline.

| Surface | Stack | Port |
|---|---|---|
| Web | Next.js 15 (App Router), React 19, plain CSS over generated tokens | 12000 |
| API | NestJS 11 on Fastify, Prisma, Postgres, Redis | 12002 |
| Media workers | BullMQ consumers, FFmpeg, sharp, thumbhash | 12003 |
| iOS | SwiftUI, Swift concurrency, AVPlayer (XcodeGen) | — |
| Android | Kotlin, Jetpack Compose, Media3 (Gradle) | — |

Specifications live in [`docs/`](docs/README.md): ten documents plus eight ADRs.

## Quick start

```bash
pnpm install
pnpm tokens                 # generate CSS / TS / Swift / Kotlin from tokens/*.json
pnpm db:migrate && pnpm db:seed
pnpm build
pnpm dev:stack              # api + workers + web
```

Then open http://localhost:12000. Seeded account: `ada@lume.app` / `lume2026light`.

Requirements: Node 22+, pnpm 10+, PostgreSQL 16+, Redis 7+, FFmpeg 6+ on `PATH`.

## Verify it end to end

```bash
pnpm verify
```

The harness registers a user, uploads `fixtures/sample.mp4` in 5 MiB parts, waits for FFmpeg, then
asserts the media record, the HLS master, every variant playlist, the post, the feed order, likes,
comments, search and auth boundaries. Last run: **35/35 checks passed**.

```
PASS  Media ready — 3.0s
PASS  Three or more HLS renditions — 720p, 540p, 360p
PASS  Master lists the ladder — 3 variants
PASS  Every variant is complete — 3/3
```

## Layout

```
apps/web        Next.js client (feed, explore, post, profile, upload, notifications, settings, auth)
apps/api        REST API under /v1 (auth, users, posts, feed, media, social, search, notifications)
apps/workers    media.process and notify.fanout consumers + FFmpeg wrapper
apps/ios        SwiftUI app
apps/android    Kotlin/Compose app
packages/       design-tokens, shared, storage, api-client, motion, config
infra/          Docker Compose, Dockerfiles, Kubernetes base, start script
docs/           00-brand … 09-quality-bar, ADRs
tools/verify.mjs
```

## Design system

`packages/design-tokens/tokens/*.json` (DTCG) is the only place a color, size, radius or spring is
written. `pnpm tokens` compiles it to CSS custom properties, a TS module, a Swift enum and a Kotlin
object; `pnpm tokens:check` fails when any output is stale. The web maps the semantic layer to
`--lume-*` aliases in `apps/web/app/globals.css`; iOS and Android do the same in
`Design/Tokens.swift` and `design/Tokens.kt`. No app defines a raw color.

## Media pipeline

1. `POST /v1/media/uploads` → 5 MiB part plan.
2. `PUT /v1/media/uploads/:id/parts/:n` → streamed to storage at the part offset.
3. `POST /v1/media/uploads/:id/complete` → BullMQ `media.process`.
4. Worker: `ffprobe` → poster → 360p/540p/720p/1080p HLS (fMP4, 4 s segments) → storyboard + VTT →
   variants and master key committed, status `ready`.

Details and byte budgets: [`docs/07-media-pipeline.md`](docs/07-media-pipeline.md).

## Tests

```bash
pnpm typecheck
pnpm test              # shared, storage, api, workers, api-client, motion, web
pnpm tokens:check
pnpm contrast:check
pnpm verify            # end to end against a running stack
```

## Docker

```bash
docker compose -f infra/docker/compose.yml up --build
```

## Native apps

Neither native app is compiled in this environment (no Xcode, no Android SDK here).

- iOS: `cd apps/ios && xcodegen generate && open Lume.xcodeproj`; point `APIClient` at
  `http://localhost:12002`.
- Android: `cd apps/android && ./gradlew :app:assembleDebug`; emulator reaches the host at
  `http://10.0.2.2:12002`.

Both consume the generated token files, so their palettes and spacing are the same values the web
uses.

## Known limits

- Multipart upload proxies bytes through the API; production should use S3 presigned URLs
  (see [ADR 0005](docs/adr/0005-multipart-upload.md)).
- Feed is not cached by design: chronological correctness over cache hit rate.
- No moderation queue yet; reports are recorded only.
