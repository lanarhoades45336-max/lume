# 03 — Architecture

## Context

```
Person ──► Web (Next.js)  ─┐
       ──► iOS (SwiftUI)   ├──► API (NestJS/Fastify) ──► PostgreSQL
       ──► Android (Compose)┘         │                  Redis
                                      │                  Storage (fs | S3/R2)
                                      └──► Workers (BullMQ) ──► FFmpeg → HLS
```

## Containers

| Container | Responsibility | State |
|---|---|---|
| `apps/web` | Server-rendered UI, session cookies, same-origin proxy to the API | httpOnly cookies |
| `apps/api` | REST API under `/v1`, auth, upload sessions, feed, social, search, notifications | Postgres, Redis |
| `apps/workers` | `media.process`, `notify.fanout` consumers; FFmpeg; health on `:12003` | Postgres, Redis, storage |
| `postgres` | Source of truth | volume |
| `redis` | Rate limits, refresh token store, BullMQ queues | volume |
| `storage` | Uploaded originals, posters, HLS output | volume or bucket |

## API components

```
AuthModule ── AuthService ── TokenService (JWT + rotating refresh)
UsersModule ─ UserService ─ FollowService
PostsModule ─ PostService ─ FeedService (keyset cursor)
SocialModule ─ LikeService ─ CommentService ─ NotificationService
MediaModule ─ UploadService ─ MediaService (status, variants)
SearchModule ─ SearchService (Postgres full-text + trigram)
```

Cross-cutting: `AuthGuard` (bearer), `RateLimitGuard` (Redis sliding window), `ZodValidation`
(`parseBody`), `ApiError` (stable `{code, message}` envelope), request logging with route + status.

## Data model (ER, abbreviated)

```mermaid
erDiagram
  User ||--o{ Post : authors
  User ||--o{ Session : owns
  User ||--o{ Follow : follows
  User ||--o{ Like : gives
  User ||--o{ Comment : writes
  User ||--o{ Notification : receives
  Post ||--o{ MediaAsset : contains
  Post ||--o{ Like : receives
  Post ||--o{ Comment : receives
  Post ||--o{ PostHashtag : tagged
  Hashtag ||--o{ PostHashtag : appears
  MediaAsset ||--o{ MediaVariant : renditions
```

`Post` carries `state` (`processing | ready | hidden`), `caption`, `createdAt`, and a `(createdAt,
id)` index for keyset pagination. `MediaAsset` stores `kind`, `status`, dimensions, duration,
`posterKey`, `hlsMasterKey`, `thumbhash`, `dominantColor`. `MediaVariant` stores the ladder entry.

## Cache layers

1. **CDN** — `/storage/*` is immutable, `cache-control: public, max-age=31536000, immutable`.
2. **Server render** — feed pages are `force-dynamic`; media URLs are stable so the browser cache
   carries repeat views.
3. **Redis** — rate-limit counters and refresh-token records; feed is *not* cached (chronological
   correctness beats a cache).
4. **Postgres** — indexes on `(createdAt, id)`, `hashtag`, `lower(handle)`.

## Consistency

- Likes and follows are optimistic on the client, authoritative on the server; the response returns
  the canonical count and the client reconciles.
- Uploads are two-phase: `init → parts → complete`. `complete` enqueues processing and flips the
  media to `processing`; the post is created immediately and shows a processing state.
- Workers are idempotent: a repeated `complete` for the same upload returns the existing asset.

## Failure boundaries

| Failure | Behaviour |
|---|---|
| API down | Web renders an error card ("The API is unreachable"); native clients show a retry |
| Redis down | Rate limiting fails open (logged); auth refresh fails closed |
| FFmpeg missing | Job fails, media `status=failed`, post shows "Processing failed for this upload" |
| Storage unreachable | Upload part fails with the part index; client can retry the part |
| Worker crash mid-job | BullMQ retries with backoff; stale `processing` assets are re-enqueued by the worker boot sweep |

## Deployment topology

Local: `docker compose` (postgres, redis, api, workers, web) or `scripts/dev.sh` against host
processes. Production: API and workers scale horizontally behind a load balancer; storage is S3/R2
with a CDN in front; Postgres has a read replica for search-heavy traffic. See `infra/docker` and
`infra/k8s`.

## Decisions

ADRs in `docs/adr/`:

- 0001 Monorepo with pnpm + Turborepo
- 0002 NestJS on Fastify
- 0003 Prisma with explicit migrations
- 0004 Keyset pagination
- 0005 Presigned multipart uploads
- 0006 HLS ladder instead of progressive MP4
- 0007 Rotating refresh tokens
- 0008 DTCG tokens with generated platform outputs
