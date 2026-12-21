# 01 — Product Requirements Document

## 1. Executive summary

Lume is a public photo and video network with five runnable surfaces: a Next.js web client, a
NestJS/Fastify API, FFmpeg media workers, an iOS SwiftUI app, and an Android Compose app. A person
can publish a frame, watch it appear in a chronological feed, like and comment on other frames, and
search people, captions, and hashtags. Video is transcoded to adaptive HLS with a poster frame.

## 2. Problem

Publishing a photograph on today's networks means entering a ranking system: reach depends on
predicted engagement, media is compressed to fit a feed, and the author cannot tell why a post was
seen or not. Photographers who want a public portfolio end up with a static site that has no social
layer at all.

## 3. Audience and personas

| Persona | Need | What Lume gives |
|---|---|---|
| **Ada**, 34, editorial photographer | A public place for a series of frames, without a ranking | Chronological public feed, hashtags, profile grid |
| **Luz**, 27, filmmaker | Publish a 60-second clip that plays everywhere | FFmpeg → HLS ladder with poster and duration |
| **Theo**, 19, viewer | Discover work without an account | Read-only public feed, explore grid, search |

## 4. Value proposition

> Publish a frame. It appears, in order, for everyone. Nothing decides who deserves to see it.

## 5. Non-negotiable principles (each one is testable)

| Principle | Verifiable rule |
|---|---|
| Chronological | `GET /v1/feed` orders by `(created_at DESC, id DESC)`; no ranking service exists |
| Media is real | Every video post exposes an HLS master playlist with ≥3 variants that `ffprobe` can read |
| One source of design | Colors, type, space, radius and motion exist only in `packages/design-tokens/tokens/*.json`; every platform output is generated |
| No silent failure | Every API error returns `{code, message}`; every client shows the message |
| Public by default | `GET /v1/feed` requires no token; private data requires a bearer token |
| Optimistic UI | A like updates before the request resolves and rolls back on failure |

## 6. Scope by version

| Version | Scope |
|---|---|
| **MVP (shipped here)** | Auth, posts with image/video, HLS pipeline, feed, likes, comments, follow, search, notifications, web + iOS + Android clients |
| **v1.0** | Moderation queue, reports, blocks, collections, storyboards, CDN purge |
| **v1.5** | Live notifications over SSE, scheduled posts, alt text, multi-language UI |

## 7. Functional requirements

1. A person can register with email, password, handle and display name.
2. A person can sign in and receive an access token (15 min) and a rotating refresh token (30 days).
3. A signed-in person can start a multipart upload for an image or a video.
4. Parts upload directly to storage through signed URLs; the API never buffers media.
5. On completion, images get a poster, thumbhash and dominant color; videos get HLS variants.
6. A post is created with a caption and one media asset; hashtags are extracted from the caption.
7. The public feed returns posts newest first, with cursor pagination.
8. A signed-in person can like, unlike, comment, follow, and unfollow.
9. Search matches handles, display names, captions and hashtags.
10. Notifications record likes, comments and follows; they can be marked read.
11. Video plays as HLS in the web client (hls.js / native), iOS (AVPlayer) and Android (Media3).

## 8. Non-functional requirements

| Area | Requirement |
|---|---|
| Latency | `GET /v1/feed?limit=20` p95 < 120 ms locally with 10k posts |
| Upload | 60 s 1080p clip uploads in ≤ 8 parts of 5 MiB; resumable per part |
| Processing | 6 s 720p fixture → HLS master with 3 variants in < 15 s |
| Availability | API and workers restart independently; web renders an error card if the API is down |
| Security | Argon2id passwords, hashed refresh tokens, rate limits per IP and route |
| Accessibility | WCAG 2.2 AA on web: focus visible, contrast, labels, reduced motion |

## 9. Metrics

| Metric | Target | Instrumentation |
|---|---|---|
| Feed payload size | < 60 KB for 12 image posts | `curl -w '%{size_download}'` |
| HLS startup | < 2 s to first segment on localhost | hls.js `MANIFEST_PARSED` timestamp |
| Publish → visible | < 30 s for a 60 s clip | e2e harness timing |
| Empty states | 100% of list surfaces have one | manual audit checklist |

## 10. Risks and mitigation

| Risk | Mitigation |
|---|---|
| FFmpeg absent on host | Worker fails the media job with `failed` status; API exposes the state; README documents the dependency |
| Large uploads exhaust memory | 5 MiB parts, streamed to disk, never concatenated in RAM |
| Token theft | Short-lived access token in httpOnly cookie (web) or Keychain/Keystore (native); refresh rotation |
| Design drift across platforms | Tokens are generated; a parity test fails if a platform output is stale |

## 11. Non-goals

- Direct messages, stories, live streaming, shopping.
- A recommendation model of any kind.
- Editing media after publication (crop, filters) in MVP.

## 12. Glossary

| Term | Meaning |
|---|---|
| Frame | One image or video asset |
| Post | Caption + media, published by a person |
| HLS | HTTP Live Streaming; master playlist + variant playlists + segments |
| Thumbhash | Compact placeholder encoding of the poster |
| Rendition | One (name, width, height, bitrate) entry of the HLS ladder |
