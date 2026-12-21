# 06 — API Specification

Base URL: `/v1`. The generated contract lives at `/v1/openapi.json`
(`pnpm --filter @lume/api openapi` writes it to `docs/openapi.json`).

## Conventions

- JSON in, JSON out, `content-type: application/json` (upload parts use `application/octet-stream`).
- Auth: `Authorization: Bearer <accessToken>` unless marked **public**.
- Errors: `{ "code": "snake_case", "message": "Human sentence.", "details"?: {...} }`.
- Pagination: `?limit=1..30&cursor=<opaque>`; responses are `{ items, nextCursor }`.
- Timestamps are ISO 8601 UTC.

## Endpoints

### Auth

| Method | Path | Auth | Body | Response |
|---|---|---|---|---|
| POST | `/v1/auth/register` | public | `{email, password, handle, displayName}` | `{accessToken, refreshToken, user}` |
| POST | `/v1/auth/login` | public | `{email, password}` | same |
| POST | `/v1/auth/refresh` | public | `{refreshToken}` | same (rotated) |
| POST | `/v1/auth/logout` | public | `{refreshToken}` | `204` |

Rate limits: register 5/h, login 10/min, refresh 60/min per IP.

### Users

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/v1/users/me` | bearer | Full profile of the caller |
| PATCH | `/v1/users/me` | bearer | `{displayName?, bio?}` |
| GET | `/v1/users/:handle` | public | Profile with counts and `followedByMe` |
| GET | `/v1/users/:handle/posts` | public | `{items, nextCursor}` |
| POST | `/v1/users/:handle/follow` | bearer | Returns the updated profile |
| DELETE | `/v1/users/:handle/follow` | bearer | Same |

### Posts and feed

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/v1/feed` | public | Chronological, `limit` ≤ 30 |
| POST | `/v1/posts` | bearer | `{caption, mediaIds[1]}` |
| GET | `/v1/posts/:id` | public | Single post |
| DELETE | `/v1/posts/:id` | bearer | Author only |
| POST | `/v1/posts/:id/like` | bearer | `{likeCount, liked}` |
| DELETE | `/v1/posts/:id/like` | bearer | Same |
| GET | `/v1/posts/:id/comments` | public | `{items, nextCursor}` |
| POST | `/v1/posts/:id/comments` | bearer | `{body}` 1–1000 chars |
| DELETE | `/v1/comments/:id` | bearer | Comment author or post author |

### Media

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/v1/media/uploads` | bearer | `{kind, mime, bytes, width?, height?, durationMs?}` → `{uploadId, mediaId, partSize, partCount, partUrls}` |
| GET | `/v1/media/uploads/:id` | bearer | Upload state and received parts |
| PUT | `/v1/media/uploads/:id/parts/:part` | bearer | Binary body, ≤ `partSize` |
| POST | `/v1/media/uploads/:id/complete` | bearer | Enqueues processing → `MediaAsset` |
| DELETE | `/v1/media/uploads/:id` | bearer | Abandons the upload |
| GET | `/v1/media/:id` | public | Asset status, variants, URLs |
| GET | `/v1/media/:id/poster` | public | 302 to the poster object |
| GET | `/v1/media/:id/master.m3u8` | public | 302 to the HLS master playlist |

### Social and discovery

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/v1/search?q=` | public | `{posts[], users[]}` |
| GET | `/v1/notifications` | bearer | `{items, nextCursor}` |
| POST | `/v1/notifications/read` | bearer | Marks all read |
| GET | `/v1/notifications/stream` | bearer | Server-sent events |
| POST | `/v1/reports` | bearer | `{targetType, targetId, reason}` |

### Operations

| Method | Path | Notes |
|---|---|---|
| GET | `/v1/health` | `{status, db, redis, version}` |
| GET | `/metrics` | Prometheus text format |

## Error codes

| Code | HTTP | Meaning |
|---|---|---|
| `validation_error` | 400 | Zod rejected the body; `details` lists fields |
| `unauthorized` | 401 | Missing or expired token |
| `invalid_credentials` | 401 | Email/password mismatch |
| `forbidden` | 403 | Authenticated but not allowed |
| `not_found` | 404 | Resource missing |
| `handle_taken` / `email_taken` | 409 | Unique constraint |
| `rate_limited` | 429 | Sliding window exceeded |
| `payload_too_large` | 413 | Upload part or body too large |
| `upstream_unavailable` | 502 | Storage or FFmpeg dependency failed |

## Examples

```bash
# Login
curl -sX POST localhost:12002/v1/auth/login \
  -H 'content-type: application/json' \
  -d '{"email":"ada@lume.app","password":"lume2026light"}'

# Feed
curl -s 'localhost:12002/v1/feed?limit=12'

# Create a post with an existing media id
curl -sX POST localhost:12002/v1/posts \
  -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"caption":"Rooftop, 6:42pm #goldenhour","mediaIds":["<mediaId>"]}'
```
