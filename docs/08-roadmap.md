# 08 — Roadmap

## MVP — shipped in this repository

**Scope:** auth with rotating refresh, posts (image + video), multipart upload, FFmpeg → HLS,
chronological feed, likes, comments, follow, search, notifications, web/iOS/Android clients, token
pipeline, Docker Compose, verification harness.

**Exit criteria:**

- A new person registers, publishes a 6 s clip, and sees it at the top of the public feed with
  adaptive HLS playing in all three clients.
- `pnpm verify` passes: auth, upload, processing, feed, like, comment, search, and HLS assertions.
- `pnpm tokens:check` passes: generated CSS/TS/Swift/Kotlin match the JSON source.
- `pnpm typecheck && pnpm test` pass for API, workers, shared, storage, web, api-client, motion.

**Risks:** FFmpeg availability on host machines; native toolchains absent in CI; storage driver
parity between filesystem and S3.

## v1.0 — public launch

**Scope:** moderation queue and reports, blocks and mutes, collections, storyboard seek preview in
the web player, CDN purge on delete, S3 multipart with presigned URLs in production, observability
(OpenTelemetry traces, Sentry), account deletion with data export.

**Exit criteria:** a report is triaged in under 24 h through the queue; deleting a post removes
objects from the bucket and purges the CDN path; p95 feed latency < 120 ms at 10k posts.

**Risks:** moderation load; storage cost growth; CDN cache invalidation correctness.

## v1.5 — reach

**Scope:** SSE live notifications in all clients, scheduled posts, alt text and captions, UI in
Portuguese and Spanish, native share sheets, background upload on iOS/Android, HLS with audio-only
rendition for low bandwidth.

**Exit criteria:** a scheduled post publishes within 30 s of its timestamp; a background upload
survives app termination; both locales pass a copy review.

**Risks:** background execution limits on iOS; timezone handling for scheduling; translation drift.

## Explicitly not planned

Recommendation ranking, advertising, direct messages, live streaming, end-to-end encryption.
