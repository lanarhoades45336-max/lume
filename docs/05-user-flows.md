# 05 — User Flows

Each flow lists the steps and the edge cases the implementation must handle.

## 1. Register

1. Person opens `/register`, enters display name, handle, email, password (≥ 12).
2. Web posts to `/api/auth/register`; the route handler calls `POST /v1/auth/register`.
3. API validates with Zod, hashes with Argon2id, creates user + session, returns tokens.
4. Web stores tokens in httpOnly cookies and redirects to the feed.

| Scenario | System behaviour | Person sees |
|---|---|---|
| Handle taken | `409 handle_taken` | "That handle is already in use." |
| Email taken | `409 email_taken` | "That email already has an account." |
| Password too short | `400 validation_error` | Field-level message under the password |
| API down | Route returns `502` | "The server is unreachable." |

## 2. Sign in

1. Person opens `/login`, enters email and password.
2. `POST /api/auth/login` sets `lume_at` (15 min) and `lume_rt` (30 days) cookies.
3. Redirect to `/`, feed renders server-side with the access token.

| Scenario | System behaviour | Person sees |
|---|---|---|
| Wrong password | `401 invalid_credentials` | "Email or password is incorrect." |
| Rate limited (10/min) | `429 rate_limited` | "Too many attempts. Try again in a minute." |
| Expired access token | Client calls `/api/auth/refresh` once, retries | Nothing (transparent) |
| Refresh token revoked | Cookies cleared | Redirect to `/login` |

## 3. Publish an image

1. `/upload` requires a session; otherwise redirect to `/login`.
2. Person drops a file; the client probes dimensions.
3. `POST /v1/media/uploads` returns `uploadId`, `mediaId`, `partSize`, `partCount`.
4. Client PUTs each part through `/api/proxy/v1/media/uploads/:id/parts/:n`.
5. `POST .../complete` → media `processing` → worker produces poster, thumbhash, dominant color.
6. Client creates the post and polls media until `ready`, then navigates to the post.

| Scenario | System behaviour | Person sees |
|---|---|---|
| File > 20 MB image / 512 MB video | Client rejects before upload | "Images are limited to 20 MB." |
| Part fails | Upload stops at that part | "part failed (500)" and a retry button |
| Worker fails | Media `failed` | "Processing failed. Try a different file." |
| Person closes the tab | Upload abandoned; media stays `uploading` and is swept | — |

## 4. Publish a video

Same as 3, plus: the client sends `durationMs`, `width`, `height`; the worker builds an HLS ladder
(360p/540p/720p/1080p as source allows), a master playlist and a poster from the first keyframe.

| Scenario | System behaviour | Person sees |
|---|---|---|
| No audio track | FFmpeg maps video only; HLS has no audio rendition | Video plays muted |
| Odd dimensions | Scale filter forces even width/height | Nothing |
| Clip > 60 s | API rejects at `init` with `400 duration_too_long` | "Clips are limited to 60 seconds." |

## 5. Browse the feed

1. `GET /` renders server-side with `GET /v1/feed?limit=20`.
2. Cards show author, media, actions, caption. Hashtags link to search.
3. Like is optimistic: the heart fills, the count increments, the request reconciles.

| Scenario | System behaviour | Person sees |
|---|---|---|
| API unreachable | Server fetch returns an error result | Error card with the API message |
| Media processing | Card shows the poster or a processing notice | "Processing media…" |
| Empty feed | Empty state | "Nothing here yet. Be the first to post." |
| Signed out | `likedByMe=false`, like click redirects | `/login` |

## 6. Like and comment

1. Like: `POST /v1/posts/:id/like` → `{ likeCount, liked }`; unlike uses `DELETE`.
2. Comment: `POST /v1/posts/:id/comments` with `{ body }` (1–1000 chars).
3. Both emit notifications to the post author (skipped for self-actions).

| Scenario | System behaviour | Person sees |
|---|---|---|
| Double click like | Second request is idempotent (`upsert`) | One heart, count stable |
| Comment on deleted post | `404 not_found` | "This post is no longer available." |
| Comment empty | Client disables submit | Button disabled |

## 7. Follow

1. `POST /v1/users/:handle/follow` → profile with `followedByMe=true`.
2. `DELETE` reverses it. Self-follow returns `400 cannot_follow_self`.

| Scenario | System behaviour | Person sees |
|---|---|---|
| Follow yourself | `400 cannot_follow_self` | "You cannot follow yourself." |
| Unknown handle | `404 not_found` | "That profile does not exist." |

## 8. Search

1. `/explore?q=…` calls `GET /v1/search?q=…`.
2. Results: up to 12 people (handle, display name) and 24 posts (caption, hashtag).
3. Empty query renders the explore grid instead of results.

| Scenario | System behaviour | Person sees |
|---|---|---|
| Query < 2 chars | API returns empty result sets | "No posts matched." |
| Special characters | Zod trims and length-checks; query is parameterised | No injection, plain results |
| No results | Empty arrays | Both sections show empty notices |
